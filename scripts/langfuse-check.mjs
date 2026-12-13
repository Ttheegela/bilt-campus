// Checks what the concierge actually sends to Langfuse: asks two questions through the real app (in-memory database,
// recorded Bilt data, a stub model so no Anthropic credit is spent), then reads the traces back from Langfuse's
// public API and checks each one.
//
//   node --env-file=.env scripts/langfuse-check.mjs
//
// Needs LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_HOST. Writes two traces named "concierge" to that
// Langfuse project; their session ids are printed so they can be found or deleted.
import { createServer } from "node:http";
import { createHmac, randomBytes } from "node:crypto";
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

const runStart = new Date(Date.now() - 2000); // the "anon" session repeats across runs, so only look at this run
const asked = [];
// 1. Signed out, with personal data in the question.
// As app.ts does: an HMAC of the student id, or of the socket IP for a visitor ("anon" here, outside Netlify).
const session = (who) => createHmac("sha256", process.env.SESSION_SECRET).update(who).digest("hex").slice(0, 16);
const ip = "anon";
asked.push({ who: "signed out", question: "I'm Priya, priya@nyu.edu, passport L898902C3. What deals are near campus?", session: session(ip) });
await call("/api/concierge", { question: asked[0].question });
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

// Langfuse Cloud retired GET /api/public/traces (v3) on Nov 19, 2026; read observations from the v2 API instead.
const since = new Date(Date.now() - 5 * 60_000).toISOString();
let failed = false;
for (const a of asked) {
  let obs = [];
  for (let i = 0; i < 20 && !obs.length; i++) {
    await new Promise((r) => setTimeout(r, 3000)); // Langfuse ingests asynchronously
    const url = `${host}/api/public/v2/observations?fields=core,basic,usage,io&fromStartTime=${since}&toStartTime=${new Date().toISOString()}&limit=100`;
    const all = ((await (await fetch(url, { headers: auth })).json()).data ?? []).filter((o) => new Date(o.startTime) >= runStart);
    const root = all.find((o) => o.name === "concierge" && o.sessionId === a.session);
    const found = root ? all.filter((o) => o.traceId === root.traceId) : [];
    // Input and output can land a few seconds after the observation itself.
    if (found.some((o) => o.type === "GENERATION" && o.input)) obs = found;
  }
  console.log(`\n== ${a.who}: ${obs.length ? `trace ${obs[0].traceId}, session ${a.session}` : "NO TRACE FOUND"}`);
  if (!obs.length) {
    failed = true;
    continue;
  }
  const root = obs.find((o) => o.name === "concierge");
  const tools = obs.filter((o) => o.type === "TOOL" && o.name.startsWith("bilt."));
  const gens = obs.filter((o) => o.type === "GENERATION");
  // The root span's trace-level input/output (langfuse.trace.*) aren't returned by the v2 API; the generation carries
  // the prompt (facts + redacted question) and the answer.
  const gen = gens[0] ?? {};
  const question = String(gen.input ?? "").split("Student question: ").pop();
  console.log(`root input/output: ${JSON.stringify(root.input)} / ${JSON.stringify(root.output)}`);
  console.log(`question as traced: ${JSON.stringify(question)}`);
  console.log(`answer as traced:   ${JSON.stringify(gen.output)}`);
  console.log(`latency:  ${new Date(root.endTime) - new Date(root.startTime)} ms`);
  console.log(`observations: ${obs.map((o) => `${o.name} (${o.type})`).join(", ")}`);
  const checks = [
    ["one trace with one root span", obs.filter((o) => o.name === "concierge").length === 1],
    ["question is redacted (email, passport, SEVIS)", !/priya@|L898902C3|N0012345678/.test(question)],
    ["answer is traced", JSON.stringify(gen.output ?? "").includes(ANSWER)],
    ["latency recorded", new Date(root.endTime) >= new Date(root.startTime)],
    ["5 Bilt tool spans", tools.length === 5],
    ["1 generation", gens.length === 1],
    ...banned.map(([what, re]) => [`no ${what} anywhere in the trace`, !re.test(JSON.stringify(obs))]),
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
