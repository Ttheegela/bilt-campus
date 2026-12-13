// Migration 0005 (issues #17 and #18): applied on top of 0001-0004 with legacy data already in the tables, then the
// new rules checked through SQL and the API.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
delete process.env.BILT_MODE;

const { useDatabase, closeDatabase, q, one } = await import("./db.ts");
const { app } = await import("./app.ts");
const { deleteMyData, purgeExpired } = await import("./retention.ts");

const MIGRATIONS = join(import.meta.dirname, "..", "netlify", "database", "migrations");
const db = new NetlifyDB({ logger: () => {} });
const legacy = { a: "", b: "", c: "", gone: randomUUID(), newestRating: "", olderCard: "", newerCard: "" };

before(async () => {
  useDatabase(await db.start());
  await db.applyMigrations(MIGRATIONS, "0004_referral_systems");

  // Data as it could exist in production before 0005.
  const student = async (name: string, campus: string | null, isStudent = true) =>
    (await one<{ id: string }>("INSERT INTO students (display_name, campus, is_student) VALUES ($1, $2, $3) RETURNING id", [name, campus, isStudent]))!.id;
  legacy.a = await student("Legacya", "nyu");
  legacy.b = await student("Legacyb", "rutgers-nb");
  legacy.c = await student("Legacyc", null, false);
  for (const [pm, at] of [["Raritan PM", "2026-12-01"], ["raritan pm", "2026-12-02"], ["RARITAN PM", "2026-12-03"]]) {
    await q("INSERT INTO ratings (student_id, property_manager, answers, created_at) VALUES ($1, $2, '{}'::jsonb, $3)", [legacy.a, pm, at]);
  }
  legacy.newestRating = (await one<{ id: string }>("SELECT id FROM ratings WHERE created_at = '2026-12-03'"))!.id;
  const card = async (at: string) =>
    (await one<{ id: string }>(
      "INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons, created_at) VALUES ($1, 50000, 50000, 'approved', '{}'::jsonb, $2) RETURNING id",
      [legacy.a, at],
    ))!.id;
  legacy.olderCard = await card("2026-12-01");
  legacy.newerCard = await card("2026-12-02");
  await q("INSERT INTO rental_passport_items (student_id, kind, source, period, passed) VALUES ($1, 'on_time_rent', 'bilt_rent_history', '2026-11', true)", [legacy.a]);
  await q("INSERT INTO audit_log (student_id, actor, action) VALUES ($1, 'student', 'onboarding.start'), ($2, 'student', 'onboarding.start')", [legacy.gone, legacy.a]);

  await db.applyMigrations(MIGRATIONS);
});
after(async () => {
  await closeDatabase();
  await db.stop();
});

function client() {
  let cookie = "";
  return async (path: string, body?: unknown, method = body ? "POST" : "GET") => {
    const res = await app.request(path, {
      method,
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!;
    return { status: res.status, body: (await res.json()) as any };
  };
}

async function onboarded(name: string) {
  const api = client();
  const r = await api("/api/onboarding/start", { displayName: name, campus: "nyu", acceptPrivacyNotice: true });
  return { api, id: r.body.id as string };
}

describe("0005 on a database with data", () => {
  test("duplicate ratings collapse to the newest", async () => {
    const rows = await q<{ id: string }>("SELECT id FROM ratings WHERE student_id = $1", [legacy.a]);
    assert.deepEqual(rows.map((r) => r.id), [legacy.newestRating]);
  });

  test("of two approved cards, the newest stays open and the older is closed", async () => {
    const rows = await q<{ id: string; status: string; closed: boolean }>(
      "SELECT id, status, closed_at IS NOT NULL AS closed FROM secured_cards WHERE student_id = $1 ORDER BY created_at",
      [legacy.a],
    );
    assert.deepEqual(rows, [
      { id: legacy.olderCard, status: "closed", closed: true },
      { id: legacy.newerCard, status: "approved", closed: false },
    ]);
  });

  test("demo rent months are relabelled", async () => {
    const rows = await q<{ source: string }>("SELECT source FROM rental_passport_items WHERE student_id = $1", [legacy.a]);
    assert.deepEqual(rows, [{ source: "demo_bilt_account" }]);
  });

  test("students get the school of their campus; non-students get none", async () => {
    const rows = await q<{ id: string; school_name: string | null; school_lat: number | null }>(
      "SELECT id, school_name, school_lat FROM students WHERE id = ANY($1)",
      [[legacy.a, legacy.b, legacy.c]],
    );
    const by = new Map(rows.map((r) => [r.id, r]));
    assert.equal(by.get(legacy.a)!.school_name, "New York University");
    assert.equal(by.get(legacy.a)!.school_lat, 40.7295);
    assert.equal(by.get(legacy.b)!.school_name, "Rutgers University–New Brunswick");
    assert.equal(by.get(legacy.c)!.school_name, null);
  });

  test("audit rows of students deleted before 0005 are detached; live students keep theirs", async () => {
    assert.equal((await q("SELECT 1 FROM audit_log WHERE student_id = $1", [legacy.gone])).length, 0);
    assert.equal((await q("SELECT 1 FROM audit_log WHERE student_id = $1", [legacy.a])).length, 1);
  });
});

describe("ratings: one per student per property manager", () => {
  test("the database refuses a second row, in any letter case", async () => {
    const { id } = await onboarded("Ratera");
    await q("INSERT INTO ratings (student_id, property_manager, answers) VALUES ($1, 'Hudson Lofts', '{}'::jsonb)", [id]);
    await assert.rejects(q("INSERT INTO ratings (student_id, property_manager, answers) VALUES ($1, 'HUDSON LOFTS', '{}'::jsonb)", [id]), /ratings_one_per_manager/);
  });

  test("rating again through the API replaces the answers; parallel ratings never 500", async () => {
    const { api, id } = await onboarded("Raterb");
    const rate = (pm: string, repairs: boolean) => api("/api/ratings", { propertyManager: pm, repairsWithin7Days: repairs, depositReturnedWithin30Days: true });
    assert.equal((await rate("College Ave Apartments", true)).status, 200);
    assert.equal((await rate("college ave apartments", false)).status, 200);
    const results = await Promise.all(Array.from({ length: 5 }, () => rate("College Ave Apartments", false)));
    assert.ok(results.every((r) => r.status === 200), JSON.stringify(results.map((r) => r.status)));
    const rows = await q<{ answers: { repairsWithin7Days: boolean } }>("SELECT answers FROM ratings WHERE student_id = $1", [id]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.answers.repairsWithin7Days, false);
  });
});

describe("cards: one approved card per student", () => {
  test("the database refuses a second approved card", async () => {
    const { id } = await onboarded("Carda");
    const insert = () =>
      q("INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons) VALUES ($1, 50000, 50000, 'approved', '{}'::jsonb)", [id]);
    await insert();
    await assert.rejects(insert(), /secured_cards_one_open/);
  });

  test("re-applying and double taps through the API still work", async () => {
    const { api, id } = await onboarded("Cardb");
    await api("/api/onboarding/status", { status: "student_visa" });
    await api("/api/onboarding/documents", { sampleSet: "f1-student" });
    await api("/api/consents", { type: "deposit_pledge", accepted: true });
    const apply = (depositCents: number) => api("/api/card/apply", { depositCents, hasIndependentIncome: true });
    assert.equal((await apply(30000)).body.status, "approved");
    assert.equal((await apply(90000)).body.status, "approved");
    const taps = await Promise.all(Array.from({ length: 5 }, () => apply(50000)));
    assert.ok(taps.every((r) => r.status === 200), JSON.stringify(taps.map((r) => r.status)));
    const open = await q("SELECT limit_cents FROM secured_cards WHERE student_id = $1 AND status = 'approved'", [id]);
    assert.deepEqual(open, [{ limit_cents: 50000 }]);
  });
});

describe("rent history source", () => {
  test("the Rental Passport stores the demo account's months as demo_bilt_account", async () => {
    const { api, id } = await onboarded("Rentera");
    assert.equal((await api("/api/passport")).status, 200);
    const sources = await q<{ source: string }>("SELECT DISTINCT source FROM rental_passport_items WHERE student_id = $1", [id]);
    assert.deepEqual(sources, [{ source: "demo_bilt_account" }]);
  });
});

describe("any school (#17)", () => {
  test("a student can store any school with its coordinates and no sample-partner campus", async () => {
    const row = await one<{ campus: string | null }>(
      "INSERT INTO students (display_name, school_name, school_lat, school_lon) VALUES ('Schoola', 'Ohio State University', 40.0067, -83.0305) RETURNING campus",
    );
    assert.equal(row!.campus, null);
  });

  test("a student needs a school, a non-student has none, and a point needs both coordinates", async () => {
    await assert.rejects(q("INSERT INTO students (display_name, is_student) VALUES ('Schoolb', true)"), /students_school_if_student/);
    await assert.rejects(q("INSERT INTO students (display_name, is_student, campus) VALUES ('Schoolc', false, 'nyu')"), /students_school_if_student/);
    await assert.rejects(q("INSERT INTO students (display_name, school_name, school_lat) VALUES ('Schoold', 'Somewhere College', 40)"), /students_school_point/);
    await assert.rejects(q("INSERT INTO students (display_name, campus) VALUES ('Schoole', 'harvard')"), /students_campus_check/);
  });

  test("today's two-campus onboarding stores the school", async () => {
    const { id } = await onboarded("Schoolf");
    const row = await one<{ school_name: string; campus: string }>("SELECT school_name, campus FROM students WHERE id = $1", [id]);
    assert.deepEqual({ ...row }, { school_name: "New York University", campus: "nyu" });
  });
});

describe("DS-2019", () => {
  test("is an accepted document type; unknown types still aren't", async () => {
    const { id } = await onboarded("Jonea");
    const insert = (docType: string) =>
      q(
        "INSERT INTO identity_checks (student_id, doc_type, document_number_enc, method, result, retain_until) VALUES ($1, $2, 'v1.x', 'sample_document_demo', 'verified', '2031-01-01')",
        [id, docType],
      );
    await insert("ds2019");
    await assert.rejects(insert("visa"), /identity_checks_doc_type_check/);
  });
});

describe("delete my data and the daily purge", () => {
  test("deleting a student detaches every audit row they had", async () => {
    const { api, id } = await onboarded("Auditera");
    await api("/api/consents", { type: "rent_reporting", accepted: true });
    assert.ok((await q("SELECT 1 FROM audit_log WHERE student_id = $1", [id])).length >= 2);
    assert.ok(await deleteMyData(id));
    assert.equal((await q("SELECT 1 FROM audit_log WHERE student_id = $1", [id])).length, 0);
  });

  test("abandoned orders are purged; one that may have been paid is kept 30 days (F18)", async () => {
    const order = async (status: string, age: string, reference: string | null = null) =>
      (await one<{ id: string }>(
        `INSERT INTO orders (deal_id, amount_cents, status, checkout_reference, created_at) VALUES ('coffee-pass', 1500, $1, $3, now() - $2::interval) RETURNING id`,
        [status, age, reference],
      ))!.id;
    const neverReachedCheckout = await order("created", "3 days");
    const failed = await order("failed", "2 days", "cs_failed");
    const cancelled = await order("cancelled", "2 days", "cs_cancelled");
    // Paid on Bilt Checkout, tab closed before the app confirmed it: still 'created', with a reference.
    const maybePaid = await order("created", "3 days", "cs_maybe_paid");
    const maybePaidLongAgo = await order("created", "31 days", "cs_old");
    const paid = await order("paid", "400 days", "cs_paid");
    const fresh = await order("created", "1 hour");
    const r = await purgeExpired();
    assert.ok(r.unpaidOrders >= 4);
    const left = new Set((await q<{ id: string }>("SELECT id FROM orders")).map((o) => o.id));
    const kept = (id: string) => left.has(id);
    assert.deepEqual(
      { neverReachedCheckout: kept(neverReachedCheckout), failed: kept(failed), cancelled: kept(cancelled), maybePaid: kept(maybePaid), maybePaidLongAgo: kept(maybePaidLongAgo), paid: kept(paid), fresh: kept(fresh) },
      { neverReachedCheckout: false, failed: false, cancelled: false, maybePaid: true, maybePaidLongAgo: false, paid: true, fresh: true },
    );
  });

  test("detached audit rows go after 25 months; rows of live students never do", async () => {
    const { id } = await onboarded("Auditerb");
    await q("INSERT INTO audit_log (student_id, actor, action, at) VALUES (NULL, 'system', 'qa.old', '2030-01-15'), (NULL, 'system', 'qa.recent', '2030-06-01'), ($1, 'student', 'qa.live', '2030-01-15')", [id]);
    const r = await purgeExpired("2032-03-01"); // 25 months earlier: 2030-02-01
    assert.ok(r.auditEntries >= 1);
    const actions = (await q<{ action: string }>("SELECT action FROM audit_log WHERE action LIKE 'qa.%'")).map((a) => a.action).sort();
    assert.deepEqual(actions, ["qa.live", "qa.recent"]);
  });
});
