// Checks what the concierge actually sends to Langfuse: asks two questions through the real app (in-memory database,
// recorded Bilt data, a stub model so no Anthropic credit is spent), then reads the traces back from Langfuse's
// public API and checks each one.
//
//   node --env-file=.env scripts/langfuse-check.mjs
//
// Needs LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_HOST. Writes two traces named "concierge" to that
// Langfuse project; their session ids are printed so they can be found or deleted.
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

const { LANGFUSE_PUBLIC_KEY: pk, LANGFUSE_SECRET_KEY: sk, LANGFUSE_HOST: host = "https://us.cloud.langfuse.com" } = process.env;
if (!pk || !sk) throw new Error("Set LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY.");

const ANSWER = "QA check: here are sample partner deals near campus.";
const model = createServer((req, res) => {
  req.resume().on("end", () => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: "msg_qa", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: ANSWER }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 20 } }));
  });
});
await new Promise((r) => model.listen(0, "127.0.0.1", r));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${model.address().port}`;
process.env.ANTHROPIC_API_KEY = "stub";
process.env.BILT_MODE = "recorded";
process.env.DATA_ENCRYPTION_KEY ||= randomBytes(32).toString("base64");
process.env.SESSION_SECRET ||= randomBytes(32).toString("base64");

const { useDatabase, closeDatabase } = await import("../server/db.ts");
const { app } = await import("../server/app.ts");
const loyalty = (await import("../fixtures/get_loyalty_user.json", { with: { type: "json" } })).default;
const score = (await import("../fixtures/get_user_credit_score.json", { with: { type: "json" } })).default;
const db = new NetlifyDB({ logger: () => {} });
useDatabase(await db.start());
await db.applyMigrations(join(import.meta.dirname, "..", "netlify", "database", "migrations"));

let cookie = "";
const call = async (path, body, headers = {}) => {
  const res = await app.request(path, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify(body) });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  return res.json();
};

const asked = [];
// 1. Signed out, with personal data in the question.
const session = (who) => createHash("sha256").update(who).digest("hex").slice(0, 16); // as app.ts does
const ip = `198.51.100.${Math.floor(Math.random() * 250)}`;
asked.push({ who: "signed out", question: "I'm Priya, priya@nyu.edu, passport L898902C3. What deals are near campus?", session: session(ip) });
await call("/api/concierge", { question: asked[0].question }, { "x-forwarded-for": ip });
// 2. Signed in with an approved card.
const { id } = await call("/api/onboarding/start", { displayName: "Priya", campus: "nyu", acceptPrivacyNotice: true });
await call("/api/onboarding/status", { status: "student_visa" });
await call("/api/onboarding/documents", { sampleSet: "f1-student" });
await call("/api/consents", { type: "deposit_pledge", accepted: true });
await call("/api/card/apply", { depositCents: 50000 });
asked.push({ who: "signed in", question: "Why is my limit $500? My SEVIS is N0012345678.", session: session(id) });
await call("/api/concierge", { question: asked[1].question });

await new Promise((r) => setTimeout(r, 2000)); // the app sends traces without awaiting
const auth = { authorization: `Basic ${Buffer.from(`${pk}:${sk}`).toString("base64")}` };
const banned = [
  ["name", /Priya/],
  ["email", /priya@nyu\.edu/],
  ["passport number", /L898902C3/],
  ["SEVIS id", /N0012345678/],
  ["points", new RegExp(`Bilt points|${loyalty.availablePoints.toLocaleString("en-US")}`)],
  ["credit score", new RegExp(`Credit score|\\b${score.credit_score}\\b`)],
];

let failed = false;
for (const a of asked) {
  let trace;
  for (let i = 0; i < 20 && !trace; i++) {
    await new Promise((r) => setTimeout(r, 3000)); // Langfuse ingests asynchronously
    const list = await (await fetch(`${host}/api/public/traces?sessionId=${a.session}&limit=5`, { headers: auth })).json();
    const t = list.data?.[0];
    if (t) trace = await (await fetch(`${host}/api/public/traces/${t.id}`, { headers: auth })).json();
  }
  console.log(`\n== ${a.who}: ${trace ? `trace ${trace.id}, session ${trace.sessionId}` : "NO TRACE FOUND"}`);
  if (!trace) {
    failed = true;
    continue;
  }
  const obs = trace.observations ?? [];
  console.log(`input:    ${JSON.stringify(trace.input)}`);
  console.log(`output:   ${JSON.stringify(trace.output)}`);
  console.log(`latency:  ${trace.latency ?? "?"} s`);
  console.log(`observations: ${obs.map((o) => `${o.name} (${o.type})`).join(", ")}`);
  const tools = obs.filter((o) => o.name?.startsWith("bilt."));
  const checks = [
    ["redacted input", !/priya@|L898902C3|N0012345678/.test(JSON.stringify(trace.input))],
    ["output is the answer", JSON.stringify(trace.output).includes(ANSWER)],
    ["5 Bilt tool spans", tools.length === 5],
    ["1 generation", obs.filter((o) => o.type === "GENERATION").length === 1],
    ...banned.map(([what, re]) => [`no ${what} anywhere in the trace`, !re.test(JSON.stringify(trace))]),
  ];
  for (const [what, ok] of checks) {
    console.log(`  ${ok ? "PASS" : "FAIL"} ${what}`);
    failed ||= !ok;
  }
}
await closeDatabase();
await db.stop();
model.close();
process.exitCode = failed ? 1 : 0;
