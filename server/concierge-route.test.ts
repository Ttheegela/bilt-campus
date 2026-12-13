// The concierge route against a real (in-memory) Postgres and a stub model: what the model is told about the
// student's school. No Anthropic or Langfuse account is touched.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";
import partners from "../data/partners.json" with { type: "json" };
import nyuRestaurants from "../fixtures/omnisearch_nyu.json" with { type: "json" };

const requests: any[] = [];
const model = createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    requests.push(JSON.parse(raw));
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        id: "msg_stub",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-5-5",
        content: [{ type: "text", text: "Here's what I found." }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 5 },
      }),
    );
  });
});
await new Promise<void>((r) => model.listen(0, "127.0.0.1", r));

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
process.env.ANTHROPIC_API_KEY = "stub";
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
delete process.env.LANGFUSE_PUBLIC_KEY;
delete process.env.BILT_MODE;

const { useDatabase, closeDatabase, q } = await import("./db.ts");
const { app } = await import("./app.ts");
const db = new NetlifyDB({ logger: () => {} });
before(async () => {
  useDatabase(await db.start());
  await db.applyMigrations(join(import.meta.dirname, "..", "netlify", "database", "migrations"));
});
after(async () => {
  await closeDatabase();
  await db.stop();
  model.close();
});

async function askAs(start: Record<string, unknown>, question: string) {
  let cookie = "";
  const post = async (path: string, body: unknown) => {
    const res = await app.request(path, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!;
    return res;
  };
  assert.equal((await post("/api/onboarding/start", { displayName: "Sam", acceptPrivacyNotice: true, ...start })).status, 200);
  const before = requests.length;
  assert.equal((await post("/api/concierge", { question })).status, 200);
  const call = requests[before];
  return { prompt: JSON.stringify(call.messages), webSearch: call.tools.find((t: { name: string }) => t.name === "web_search") };
}

test("a student at a school outside the sample areas gets that school, not NYU", async () => {
  const { prompt, webSearch } = await askAs({ school: { name: "UCLA", lat: 34.0689, lon: -118.4452 } }, "what's good to eat near campus?");
  assert.match(prompt, /School: UCLA/);
  for (const nyu of ["NYU", "Washington Square", "New York", ...partners.filter((p) => p.campus === "nyu").map((p) => p.name), ...nyuRestaurants.merchants.map((m) => m.name)]) {
    assert.ok(!prompt.includes(nyu), `prompt mentions ${nyu}`);
  }
  assert.match(prompt, /Partner deals near campus \(examples\): none near this school yet/);
  assert.equal(webSearch.user_location, undefined, "no New York search location");
});

test("an NYU student still gets NYU's sample partners and a New York search location", async () => {
  const { prompt, webSearch } = await askAs({ campus: "nyu" }, "best deal near campus?");
  assert.match(prompt, /School: New York University/);
  assert.ok(prompt.includes(partners.find((p) => p.campus === "nyu")!.name));
  assert.equal(webSearch.user_location.city, "New York");
});

test("each answer records its token spend for the admin dashboard, with no question text", async () => {
  await askAs({ campus: "nyu" }, "a question about my rent");
  const rows = await q<Record<string, unknown>>("SELECT * FROM concierge_usage ORDER BY id DESC LIMIT 1");
  assert.equal(rows[0]!.input_tokens, 10);
  assert.equal(rows[0]!.output_tokens, 5);
  assert.equal(rows[0]!.cost_microusd, 10 * 2 + 5 * 10);
  assert.equal(rows[0]!.school_name, "New York University");
  assert.ok(!JSON.stringify(rows).includes("rent"));
});
