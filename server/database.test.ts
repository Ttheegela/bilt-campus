// Database lane tests: migration 0002, delete-my-data, the purge, the demo seed and the partner switch.
// Runs against an in-memory Postgres (@netlify/database-dev) with the production migrations applied.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
process.env.WHOP_WEBHOOK_SECRET = "ws_database_test_secret";
delete process.env.WHOP_PRODUCT_ID;
delete process.env.BILT_MODE;

const { useDatabase, closeDatabase, q, one } = await import("./db.ts");
const { deleteMyData, purgeExpired } = await import("./retention.ts");
const { seed, seedId, DEMO_STUDENTS, SEED_CONSENT_VERSION } = await import("./seed.ts");
const { decrypt } = await import("./crypto.ts");
const { savePartnerDeal, handleWhopWebhook } = await import("../whop/store.ts");
const { signWhopPayload } = await import("../whop/verify.ts");

const MIGRATIONS = join(import.meta.dirname, "..", "netlify", "database", "migrations");
const db = new NetlifyDB({ logger: () => {} });
let applied: string[] = [];
/** The database's own "today" (UTC), so date checks hold whatever the local time is. */
let TODAY = "";

before(async () => {
  useDatabase(await db.start());
  applied = await db.applyMigrations(MIGRATIONS);
  TODAY = (await one<{ d: string }>("SELECT current_date::text AS d"))!.d;
});
after(async () => {
  await closeDatabase();
  await db.stop();
});

/** Inserts a student with one row in every table. `card` picks what card history they have. */
async function makeStudent(card: "opened" | "declined_only" | "none") {
  const [s] = await q<{ id: string }>(
    "INSERT INTO students (display_name, campus, status, is_under_21) VALUES ('Testname', 'nyu', 'student_visa', false) RETURNING id",
  );
  const id = s!.id;
  await q(
    `INSERT INTO identity_checks (student_id, doc_type, document_number_enc, method, result, retain_until)
     VALUES ($1, 'passport', 'v1.x.y.z', 'sample_document_demo', 'verified', (current_date + interval '5 years')::date)`,
    [id],
  );
  for (const type of ["privacy_notice", "rent_reporting", "deposit_pledge"]) {
    await q("INSERT INTO consents (student_id, type, version) VALUES ($1, $2, 'v-test')", [id, type]);
  }
  if (card !== "none") {
    await q(`INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons)
             VALUES ($1, 20000, 0, 'declined', '{"reasons":["test"]}')`, [id]);
  }
  if (card === "opened") {
    await q(`INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons)
             VALUES ($1, 50000, 50000, 'approved', '{"reasons":["test"]}')`, [id]);
  }
  await q("INSERT INTO rental_passport_items (student_id, kind, source, period, passed) VALUES ($1, 'on_time_rent', 'sample', '2026-11', true)", [id]);
  await q("INSERT INTO passport_shares (student_id, token, recipient, expires_at) VALUES ($1, $2, 'Sample landlord', now() + interval '7 days')", [id, randomBytes(8).toString("hex")]);
  await q(`INSERT INTO ratings (student_id, property_manager, answers) VALUES ($1, 'Sample PM', '{"repairsOnTime":true}')`, [id]);
  await q("INSERT INTO referrals (student_id, code, property) VALUES ($1, $2, 'Sample building')", [id, randomBytes(6).toString("hex")]);
  await q("INSERT INTO orders (student_id, deal_id, amount_cents, status) VALUES ($1, 'maple-steam-cafe', 1500, 'paid')", [id]);
  return id;
}

const count = async (table: string, where: string, params: unknown[]) =>
  Number((await one<{ n: string }>(`SELECT count(*) AS n FROM ${table} WHERE ${where}`, params))!.n);

describe("migration 0002", () => {
  test("every migration applies, in order, on an empty database", () => {
    assert.deepEqual(applied, ["0001_init", "0002_retention_and_disputes", "0003_invite_links", "0004_referral_systems", "0005_data_review", "0006_order_purge", "0007_accounts_admin"]);
  });

  test("consents and card decisions are detached, not deleted, with their student", async () => {
    const rules = await q<{ table_name: string; delete_rule: string }>(
      `SELECT tc.table_name, rc.delete_rule FROM information_schema.referential_constraints rc
         JOIN information_schema.table_constraints tc ON tc.constraint_name = rc.constraint_name
        WHERE tc.table_name IN ('consents', 'secured_cards') ORDER BY 1`,
    );
    assert.deepEqual(rules, [
      { table_name: "consents", delete_rule: "SET NULL" },
      { table_name: "secured_cards", delete_rule: "SET NULL" },
    ]);
  });

  test("new consents and cards get a retain_until date by default", async () => {
    const id = await makeStudent("opened");
    const card = await one<{ months: number }>(
      "SELECT ((retain_until - created_at::date) / 30.4)::int AS months FROM secured_cards WHERE student_id = $1 LIMIT 1", [id]);
    assert.equal(card!.months, 25, "Reg B 1002.12(b)(1): 25 months");
    const consent = await one<{ years: number }>(
      "SELECT ((retain_until - accepted_at::date) / 365)::int AS years FROM consents WHERE student_id = $1 LIMIT 1", [id]);
    assert.equal(consent!.years, 2);
  });

  test("ratings are tenant-to-manager only", async () => {
    const id = await makeStudent("none");
    await assert.rejects(
      q(`INSERT INTO ratings (student_id, direction, property_manager, answers) VALUES ($1, 'manager_to_tenant', 'PM', '{}')`, [id]),
      /ratings_direction_check/,
    );
  });

  test("a property-manager fact must name who reported it", async () => {
    const id = await makeStudent("none");
    await assert.rejects(
      q("INSERT INTO rental_passport_items (student_id, kind, source, period, passed) VALUES ($1, 'lease_completed', 'property_manager', '2025-26', true)", [id]),
      /rental_passport_items_manager_named/,
    );
    await q(
      "INSERT INTO rental_passport_items (student_id, kind, source, period, passed, reported_by) VALUES ($1, 'lease_completed', 'property_manager', '2025-26', true, 'Sample PM')",
      [id],
    );
  });

  test("a dispute moves from open to a resolved outcome, never half-recorded", async () => {
    const id = await makeStudent("none");
    const [item] = await q<{ id: string }>("SELECT id FROM rental_passport_items WHERE student_id = $1", [id]);
    const set = (sql: string) => q(`UPDATE rental_passport_items SET ${sql} WHERE id = $1`, [item!.id]);
    const status = async () =>
      (await one<{ dispute_status: string | null; resolved: boolean }>(
        "SELECT dispute_status, resolved_at IS NOT NULL AS resolved FROM rental_passport_items WHERE id = $1", [item!.id]))!;

    // The app's dispute route sets only disputed_at and the note; the status is recorded as 'open'.
    await set("disputed_at = now() - interval '1 minute', dispute_note = 'Paid on time'");
    assert.deepEqual(await status(), { dispute_status: "open", resolved: false });
    await assert.rejects(set("dispute_status = 'corrected'"), /dispute_state/, "an outcome needs resolved_at");
    await assert.rejects(set("resolved_at = now()"), /dispute_state/, "an open dispute has no resolved_at");
    await set("dispute_status = 'corrected', resolved_at = now(), passed = true");
    assert.deepEqual(await status(), { dispute_status: "corrected", resolved: true });
    await assert.rejects(set("dispute_status = 'withdrawn'"), /dispute_(status_check|state)/, "only open, corrected, confirmed");
    await assert.rejects(set("disputed_at = NULL"), /dispute_state/, "a recorded outcome can't lose its dispute");

    // Disputing again reopens it.
    await set("disputed_at = now() + interval '1 minute'");
    assert.deepEqual(await status(), { dispute_status: "open", resolved: false });
  });

  test("identity checks hold a vendor reference, never name, birth date or address", async () => {
    const cols = (await q<{ column_name: string }>(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'identity_checks'",
    )).map((c) => c.column_name);
    assert.ok(cols.includes("vendor_reference"));
    assert.ok(!cols.some((c) => /name|birth|dob|address|nationality/.test(c)), cols.join(","));
  });

  test("student_id indexes exist on ratings, referrals and orders", async () => {
    const names = (await q<{ indexname: string }>("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'")).map((r) => r.indexname);
    for (const ix of ["ratings_student", "referrals_student", "orders_student"]) assert.ok(names.includes(ix), ix);
  });
});

describe("deleteMyData", () => {
  test("with an opened card: keeps the CIP record, card decisions and pledge, removes everything else", async () => {
    const id = await makeStudent("opened");
    const result = await deleteMyData(id, TODAY);
    assert.deepEqual(result, {
      deleted: true,
      keptCipRecord: true,
      kept: { identityChecks: 1, cardDecisions: 2, depositPledges: 1 },
      removed: { consents: 2, passportItems: 1, passportShares: 1, ratings: 1, referrals: 1, inviteLinks: 0, inviteSignups: 0 },
    });

    assert.equal(await count("students", "id = $1", [id]), 0);
    for (const table of ["rental_passport_items", "passport_shares", "ratings", "referrals"]) {
      assert.equal(await count(table, "student_id = $1", [id]), 0, table);
    }
    // Kept rows are detached; nothing still points at the student.
    for (const table of ["identity_checks", "consents", "secured_cards", "orders"]) {
      assert.equal(await count(table, "student_id = $1", [id]), 0, table);
    }

    // Kept until the later of 25 months after the decision (Reg B) and 2 years after closing (Reg Z).
    const card = await one<{ status: string; closed: boolean; retain_until: string; expected: string }>(
      `SELECT status, closed_at IS NOT NULL AS closed, retain_until::text,
              GREATEST((created_at + interval '25 months')::date, ($1::date + interval '2 years')::date)::text AS expected
         FROM secured_cards WHERE student_id IS NULL AND deposit_cents = 50000 ORDER BY created_at DESC LIMIT 1`,
      [TODAY],
    );
    assert.equal(card!.status, "closed", "open card closed");
    assert.equal(card!.closed, true);
    assert.equal(card!.retain_until, card!.expected);

    const pledge = await one<{ retain_until: string; withdrawn: boolean }>(
      `SELECT retain_until::text, withdrawn_at IS NOT NULL AS withdrawn FROM consents
        WHERE student_id IS NULL AND type = 'deposit_pledge' AND version = 'v-test' ORDER BY accepted_at DESC LIMIT 1`,
    );
    assert.equal(pledge!.withdrawn, true);
    assert.equal(pledge!.retain_until, card!.retain_until, "pledge kept as long as the card records it backs");

    const cip = await one<{ retain_until: string }>(
      "SELECT retain_until::text FROM identity_checks WHERE student_id IS NULL ORDER BY verified_at DESC LIMIT 1",
    );
    const fiveYears = (await one<{ d: string }>("SELECT ($1::date + interval '5 years')::date::text AS d", [TODAY]))!.d;
    assert.equal(cip!.retain_until, fiveYears, "CIP: 5 years after the account closes");

    const log = await one<{ detail: unknown }>("SELECT detail FROM audit_log WHERE action = 'data.delete' ORDER BY id DESC LIMIT 1");
    assert.ok(!JSON.stringify(log!.detail).includes("Testname"), "no personal data in the audit log");
  });

  test("without a card: deletes the CIP record and every consent", async () => {
    const id = await makeStudent("none");
    const before = await count("identity_checks", "student_id IS NULL", []);
    const result = await deleteMyData(id, TODAY);
    assert.equal(result!.keptCipRecord, false);
    assert.deepEqual(result!.kept, { identityChecks: 0, cardDecisions: 0, depositPledges: 0 });
    assert.equal(result!.removed.consents, 3);
    assert.equal(await count("identity_checks", "student_id IS NULL", []), before, "no CIP record kept");
  });

  test("a declined application keeps the decision and pledge, but not the CIP record", async () => {
    const id = await makeStudent("declined_only");
    const result = await deleteMyData(id, TODAY);
    assert.equal(result!.keptCipRecord, false);
    assert.deepEqual(result!.kept, { identityChecks: 0, cardDecisions: 1, depositPledges: 1 });
  });

  test("returns null for an unknown, malformed or already-deleted student", async () => {
    assert.equal(await deleteMyData("00000000-0000-4000-8000-000000000000"), null);
    assert.equal(await deleteMyData("not-a-uuid"), null);
    const id = await makeStudent("none");
    assert.ok(await deleteMyData(id));
    assert.equal(await deleteMyData(id), null);
  });
});

describe("purgeExpired", () => {
  test("removes only detached rows past retain_until that are not on legal hold", async () => {
    const insert = async (studentId: string | null, retainUntil: string, hold = false) => {
      const [r] = await q<{ id: string }>(
        `INSERT INTO identity_checks (student_id, doc_type, document_number_enc, method, result, retain_until, legal_hold)
         VALUES ($1, 'passport', 'v1.x.y.z', 'sample_document_demo', 'verified', $2, $3) RETURNING id`,
        [studentId, retainUntil, hold],
      );
      return r!.id;
    };
    const live = await makeStudent("none");
    const expired = await insert(null, "2039-12-31");
    const notYet = await insert(null, "2040-06-01");
    const onHold = await insert(null, "2039-12-31", true);
    const attached = await insert(live, "2039-12-31");

    const result = await purgeExpired("2040-01-01");
    assert.equal(result.asOf, "2040-01-01");
    assert.ok(result.identityChecks >= 1);

    const left = new Set((await q<{ id: string }>("SELECT id FROM identity_checks")).map((r) => r.id));
    assert.equal(left.has(expired), false, "expired and detached: purged");
    assert.equal(left.has(notYet), true, "not yet expired: kept");
    assert.equal(left.has(onHold), true, "legal hold: kept");
    assert.equal(left.has(attached), true, "still attached to a student: kept");

    const log = await one<{ n: string }>("SELECT count(*) AS n FROM audit_log WHERE action = 'retention.purge'");
    assert.ok(Number(log!.n) >= 1);
  });

  test("rejects a malformed date", async () => {
    await assert.rejects(purgeExpired("12/12/2026"), /YYYY-MM-DD/);
  });
});

describe("seed", () => {
  test("adds 3 fictional students once; running it again adds nothing", async () => {
    const ids = DEMO_STUDENTS.map((s) => seedId(s.n, 0));
    const tally = async () => {
      const out: Record<string, number> = {};
      for (const t of ["students", "identity_checks", "consents", "secured_cards", "rental_passport_items"]) {
        out[t] = await count(t, t === "students" ? "id = ANY($1::uuid[])" : "student_id = ANY($1::uuid[])", [ids]);
      }
      return out;
    };
    assert.deepEqual(await seed(), { studentsAdded: 3 });
    const first = await tally();
    assert.deepEqual(await seed(), { studentsAdded: 0 });
    assert.deepEqual(await tally(), first);
    assert.deepEqual(first, { students: 3, identity_checks: 4, consents: 8, secured_cards: 4, rental_passport_items: 6 });
  });

  test("demo records are clearly samples, encrypted and realistic", async () => {
    const docs = await q<{ method: string; document_number_enc: string }>(
      "SELECT method, document_number_enc FROM identity_checks WHERE id::text LIKE 'b17c5eed-%'",
    );
    for (const d of docs) {
      assert.equal(d.method, "sample_document_demo");
      assert.ok(!d.document_number_enc.includes("SAMPLE"), "stored encrypted");
      assert.match(decrypt(d.document_number_enc), /^SAMPLE/);
    }
    const sam = await q<{ status: string; reasons: { reasons: string[] } }>(
      "SELECT status, reasons FROM secured_cards WHERE student_id = $1 ORDER BY created_at", [seedId(3, 0)]);
    assert.deepEqual(sam.map((c) => c.status), ["declined", "approved"]);
    assert.match(sam[0]!.reasons.reasons[0]!, /1026\.51\(b\)/);
    const dispute = await one<{ dispute_status: string; resolved: boolean }>(
      "SELECT dispute_status, resolved_at IS NOT NULL AS resolved FROM rental_passport_items WHERE student_id = $1 AND disputed_at IS NOT NULL",
      [seedId(2, 0)],
    );
    assert.deepEqual(dispute, { dispute_status: "corrected", resolved: true });
  });

  test("Mei's invite link shows one classmate joined", async () => {
    const { inviteSummary } = await import("./invites.ts");
    assert.deepEqual(await inviteSummary(seedId(1, 0)), { code: "BC-5EED0001", joined: 1, joinedAllTime: 1 });
  });

  test("uses the same consent version as the app", async () => {
    const { CONSENT_VERSION } = await import("./app.ts");
    assert.equal(SEED_CONSENT_VERSION, CONSENT_VERSION);
  });
});

describe("partner deal switch", () => {
  test("savePartnerDeal flips active and writes an audit row each time", async () => {
    const partners = JSON.parse(readFileSync(join(import.meta.dirname, "..", "data", "partners.json"), "utf8"));
    const deal = { ...partners[1], whopMembershipId: "mem_test1" };
    const before = await count("audit_log", "actor = 'whop' AND detail->>'partnerId' = $1", [deal.id]);

    await savePartnerDeal({ ...deal, active: true });
    assert.equal((await one<{ active: boolean }>("SELECT active FROM partner_deal_state WHERE partner_id = $1", [deal.id]))!.active, true);
    await savePartnerDeal({ ...deal, active: false });
    const row = await one<{ active: boolean; whop_membership_id: string }>(
      "SELECT active, whop_membership_id FROM partner_deal_state WHERE partner_id = $1", [deal.id]);
    assert.deepEqual(row, { active: false, whop_membership_id: "mem_test1" });
    assert.equal(await count("partner_deal_state", "partner_id = $1", [deal.id]), 1);
    assert.equal(await count("audit_log", "actor = 'whop' AND detail->>'partnerId' = $1", [deal.id]), before + 2);
  });

  test("handleWhopWebhook verifies, then saves", async () => {
    const raw = readFileSync(join(import.meta.dirname, "..", "whop", "fixtures", "membership-activated.json"), "utf8");
    const ts = Math.floor(Date.now() / 1000);
    const headers = {
      "webhook-id": "msg_db_test",
      "webhook-timestamp": String(ts),
      "webhook-signature": `v1,${signWhopPayload("ws_database_test_secret", "msg_db_test", ts, raw)}`,
    };
    const deal = await handleWhopWebhook(raw, headers);
    assert.equal(deal?.id, "maple-steam-cafe");
    const row = await one<{ active: boolean }>("SELECT active FROM partner_deal_state WHERE partner_id = 'maple-steam-cafe'");
    assert.equal(row!.active, true);
    await assert.rejects(handleWhopWebhook(raw, { ...headers, "webhook-signature": "v1,AAAA" }), /signature/);
  });
});
