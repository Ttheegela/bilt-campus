// End-to-end API tests against a real (in-memory) Postgres with the production migrations applied.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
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
});

/** A tiny cookie-keeping client around app.request. */
function client() {
  let cookie = "";
  return async (path: string, init: { method?: string; body?: unknown } = {}) => {
    const res = await app.request(path, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!;
    return { status: res.status, body: (await res.json()) as any };
  };
}

test("international student onboards, gets a secured card with reasons, then deletes their data", async () => {
  const api = client();
  assert.equal((await api("/api/me")).status, 401);

  const start = await api("/api/onboarding/start", { body: { displayName: "Anna", campus: "nyu", acceptPrivacyNotice: true } });
  assert.equal(start.status, 200);
  const id = start.body.id as string;

  assert.equal((await api("/api/onboarding/status", { body: { status: "nationality:x" } })).status, 400);
  assert.deepEqual((await api("/api/onboarding/status", { body: { status: "student_visa" } })).body.documents, ["passport", "i20"]);
  assert.equal((await api("/api/onboarding/documents", { body: { sampleSet: "us-student" } })).status, 400);

  const docs = await api("/api/onboarding/documents", { body: { sampleSet: "f1-student" } });
  assert.equal(docs.body.verified, true);
  assert.equal(docs.body.documents[0].number, "•••• 02C3");

  // Nothing identifying is stored in plaintext.
  const [row] = await q<{ document_number_enc: string; issuing_country_enc: string }>(
    "SELECT document_number_enc, issuing_country_enc FROM identity_checks WHERE student_id = $1 AND doc_type = 'passport'",
    [id],
  );
  assert.ok(!row!.document_number_enc.includes("L898902C3"));
  assert.ok(!row!.issuing_country_enc.includes("UTO"));
  const columns = await q<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_name = 'students'");
  assert.ok(!columns.some((c) => /nationality|country|origin/.test(c.column_name)));

  // No pledge yet: declined with the reason.
  const noPledge = await api("/api/card/apply", { body: { depositCents: 50000 } });
  assert.equal(noPledge.body.status, "declined");

  assert.equal((await api("/api/consents", { body: { type: "deposit_pledge", accepted: true } })).status, 200);
  const card = await api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } });
  assert.equal(card.body.status, "approved");
  assert.equal(card.body.limitCents, 50000);
  assert.equal(card.body.reasons[0], "$500 limit = your $500 deposit.");
  assert.equal(card.body.reasons[1], "8 on-time rent payments on the demo Bilt account so far.");

  const me = await api("/api/me");
  assert.equal(me.body.identityChecks.length, 2);
  assert.equal(me.body.card.limit_cents, 50000);

  const del = await api("/api/me", { method: "DELETE" });
  assert.equal(del.body.deleted, true);
  assert.equal(del.body.keptCipRecord, true);
  assert.equal((await q("SELECT 1 FROM students WHERE id = $1", [id])).length, 0);
  const kept = await q<{ student_id: string | null }>("SELECT student_id FROM identity_checks WHERE student_id IS NULL");
  assert.equal(kept.length, 2, "CIP record kept, detached from the deleted student");
  const log = await q<{ detail: unknown }>("SELECT detail FROM audit_log");
  assert.ok(!JSON.stringify(log).includes("Anna"), "audit log carries no personal data");
});

test("under-21 student without income or cosigner is declined with the Reg Z reason", async () => {
  const api = client();
  await api("/api/onboarding/start", { body: { displayName: "Jordan", campus: "rutgers-nb", acceptPrivacyNotice: true } });
  await api("/api/onboarding/status", { body: { status: "us_citizen" } });
  await api("/api/onboarding/documents", { body: { sampleSet: "us-student" } });
  await api("/api/consents", { body: { type: "deposit_pledge", accepted: true } });
  const d = await api("/api/card/apply", { body: { depositCents: 30000 } });
  assert.equal(d.body.status, "declined");
  assert.match(d.body.reasons[0], /1026\.51\(b\)/);
  assert.equal((await api("/api/card/apply", { body: { depositCents: 30000, hasCosigner21: true } })).body.status, "approved");
});

test("Rental Passport: items from rent history, dispute, share without status, revoke", async () => {
  const api = client();
  await api("/api/onboarding/start", { body: { displayName: "Mei", campus: "nyu", acceptPrivacyNotice: true } });
  await api("/api/onboarding/status", { body: { status: "student_visa" } });
  const p = await api("/api/passport");
  assert.equal(p.body.items.filter((i: { kind: string }) => i.kind === "on_time_rent").length, 8);
  assert.equal((await api("/api/passport")).body.items.length, p.body.items.length, "sync is idempotent");

  const item = p.body.items[0];
  assert.equal((await api(`/api/passport/items/${item.id}/dispute`, { body: { note: "" } })).status, 400);
  assert.equal((await api(`/api/passport/items/${item.id}/dispute`, { body: { note: "I paid this on time" } })).status, 200);

  const share = await api("/api/passport/shares", { body: { recipient: "Hudson Lofts leasing office" } });
  const viewer = client(); // a property manager with no session
  const seen = await viewer(`/api/passport/shared/${share.body.token}`);
  assert.equal(seen.status, 200);
  assert.equal(seen.body.firstName, "Mei");
  assert.ok(seen.body.items.some((i: { disputed: boolean }) => i.disputed));
  assert.ok(!/student_visa|status|country|nationality/i.test(JSON.stringify(seen.body)));

  assert.equal((await api(`/api/passport/shares/${share.body.id}`, { method: "DELETE" })).status, 200);
  assert.equal((await viewer(`/api/passport/shared/${share.body.token}`)).status, 404);
});

test("referral codes and tenant-to-manager ratings", async () => {
  const api = client();
  await api("/api/onboarding/start", { body: { displayName: "Leo", campus: "rutgers-nb", biltMember: true, acceptPrivacyNotice: true } });
  const r = await api("/api/referrals", { body: { property: "College Ave Apartments" } });
  assert.match(r.body.code, /^LEO-[0-9A-F]{6}$/);
  assert.equal((await api("/api/referrals")).body.referrals.length, 1);
  assert.equal((await api("/api/ratings", { body: { propertyManager: "Raritan Property Co", repairsWithin7Days: "yes" } })).status, 400);
  await api("/api/ratings", { body: { propertyManager: "Raritan Property Co", repairsWithin7Days: true, depositReturnedWithin30Days: false } });
  // A second rating from the same student replaces the first; totals stay hidden below 5 students.
  await api("/api/ratings", { body: { propertyManager: "raritan property co", repairsWithin7Days: false, depositReturnedWithin30Days: false } });
  const s = await api("/api/ratings/summary?propertyManager=raritan property co");
  assert.deepEqual(s.body, { n: 1, repairs: null, deposit: null });
});

test("Whop webhook: unsigned is rejected, a signed cancellation hides the partner's deal", async () => {
  const { signWhopPayload } = await import("../whop/verify.ts");
  const { readFileSync } = await import("node:fs");
  process.env.WHOP_WEBHOOK_SECRET = "ws_test_secret";
  delete process.env.WHOP_PRODUCT_ID;
  const event = JSON.parse(readFileSync(join(import.meta.dirname, "..", "whop", "fixtures", "membership-activated.json"), "utf8"));
  event.type = "membership.updated";
  event.data.status = "canceled";
  const raw = JSON.stringify(event);
  const ts = Math.floor(Date.now() / 1000);

  const unsigned = await app.request("/api/whop/webhook", { method: "POST", body: raw });
  assert.equal(unsigned.status, 401);

  const signed = await app.request("/api/whop/webhook", {
    method: "POST",
    body: raw,
    headers: { "webhook-id": "msg_1", "webhook-timestamp": String(ts), "webhook-signature": `v1,${signWhopPayload("ws_test_secret", "msg_1", ts, raw)}` },
  });
  assert.equal(signed.status, 200);
  const deals = await client()("/api/deals?campus=nyu");
  assert.ok(!deals.body.partners.some((p: { id: string }) => p.id === "maple-steam-cafe"));
});

test("concierge refuses politely when no model key is configured", async () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  const r = await client()("/api/concierge", { body: { question: "What deals are near me?" } });
  assert.equal(r.status, 502);
  if (saved) process.env.ANTHROPIC_API_KEY = saved;
});

test("live mode without the laptop token serves the recording, never the member's live data", async () => {
  process.env.BILT_MODE = "live";
  process.env.LIVE_ACCESS_TOKEN = "laptop-only-token";
  try {
    const api = client();
    await api("/api/onboarding/start", { body: { displayName: "Ravi", campus: "nyu", acceptPrivacyNotice: true } });
    const r = await api("/api/bilt/home");
    assert.equal(r.body.source, "recorded");
    assert.equal((await client()("/api/health")).body.biltMode, "recorded");
  } finally {
    delete process.env.BILT_MODE;
    delete process.env.LIVE_ACCESS_TOKEN;
  }
});

test("deals and Bilt reads work in recorded mode", async () => {
  const api = client();
  const deals = await api("/api/deals?campus=nyu");
  assert.equal(deals.status, 200);
  assert.ok(deals.body.partners.every((p: { sample: boolean }) => p.sample));
  assert.ok(deals.body.restaurants.length > 0);
  assert.ok(!deals.body.restaurants.some((r: { name: string }) => /bar|pub/i.test(r.name)));
  // Member data (points, credit score, rent) is never served to an anonymous visitor.
  assert.equal((await api("/api/bilt/home")).status, 401);
  assert.equal((await api("/api/bilt/credit-score")).status, 401);
  await api("/api/onboarding/start", { body: { displayName: "Sam", campus: "nyu", acceptPrivacyNotice: true } });
  const home = await api("/api/bilt/home");
  assert.equal(home.body.source, "recorded");
  assert.equal(home.body.onTimeRentMonths, 8);
  assert.equal((await api("/api/bilt/nope")).status, 404);
});

test("bad input gets a clean 4xx, never a 500 (QA BUG-03, BUG-04, BUG-05)", async () => {
  const api = client();
  await api("/api/onboarding/start", { body: { displayName: "Ines", campus: "nyu", acceptPrivacyNotice: true } });
  for (const depositCents of [-50000, 3_000_000_000, 1e308]) {
    const r = await api("/api/card/apply", { body: { depositCents, hasIndependentIncome: true } });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, "declined");
  }
  assert.equal((await api("/api/passport/items/not-a-uuid/dispute", { body: { note: "wrong" } })).status, 404);
  assert.equal((await api("/api/passport/shares/not-a-uuid", { method: "DELETE" })).status, 404);
  assert.equal((await api("/api/consents", { body: { type: "x".repeat(40 * 1024) } })).status, 413);
});

test("a double tap on Open my card leaves one approved card (QA BUG-11)", async () => {
  const api = client();
  const start = await api("/api/onboarding/start", { body: { displayName: "Tomas", campus: "nyu", acceptPrivacyNotice: true } });
  await api("/api/onboarding/status", { body: { status: "student_visa" } });
  await api("/api/onboarding/documents", { body: { sampleSet: "f1-student" } });
  await api("/api/consents", { body: { type: "deposit_pledge", accepted: true } });
  const results = await Promise.all(
    Array.from({ length: 5 }, () => api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } })),
  );
  assert.ok(results.every((r) => r.status === 200));
  const [row] = await q<{ n: number }>("SELECT count(*)::int AS n FROM secured_cards WHERE student_id = $1 AND status = 'approved'", [start.body.id]);
  assert.equal(row!.n, 1);
});

test("an order made in a session is only readable from that session (Skeptic F11)", async () => {
  const owner = client();
  const other = client();
  const start = await owner("/api/onboarding/start", { body: { displayName: "Ola", campus: "nyu", acceptPrivacyNotice: true } });
  const [order] = await q<{ id: string }>(
    "INSERT INTO orders (student_id, deal_id, amount_cents, status, checkout_reference) VALUES ($1, 'coffee-pass', 2000, 'paid', 'cs_test') RETURNING id",
    [start.body.id],
  );
  assert.equal((await owner(`/api/checkout/${order!.id}`)).body.status, "paid");
  assert.equal((await other(`/api/checkout/${order!.id}`)).status, 404);
});

test("a student can pick any school; the sample-partner area comes from its coordinates (issue #17)", async () => {
  const api = client();
  assert.equal((await api("/api/onboarding/start", { body: { displayName: "Ana", school: { name: "", lat: 1, lon: 1 }, acceptPrivacyNotice: true } })).status, 400);
  const start = await api("/api/onboarding/start", {
    body: { displayName: "Ana", school: { name: "Columbia University", lat: 40.8077, lon: -73.9625 }, acceptPrivacyNotice: true },
  });
  assert.equal(start.status, 200);
  const me = (await api("/api/me")).body.student;
  assert.equal(me.school_name, "Columbia University");
  assert.equal(me.campus, null); // no sample partners near Columbia
  const nyu = client();
  await nyu("/api/onboarding/start", { body: { displayName: "Ben", school: { name: "New York University", lat: 40.7295, lon: -73.9965 }, acceptPrivacyNotice: true } });
  assert.equal((await nyu("/api/me")).body.student.campus, "nyu");
});
