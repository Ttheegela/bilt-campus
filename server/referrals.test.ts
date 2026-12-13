// The two referral systems (migration 0004): invite links for anyone, students or not, and housing referrals
// between existing Bilt members. In-memory Postgres with every migration applied, plus the real API.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
delete process.env.BILT_MODE;

const { useDatabase, closeDatabase, q, one } = await import("./db.ts");
const { acceptHousingReferral, housingReferralPreview, normalizeReferralCode, setBiltMember, isBiltMember } = await import("./referrals.ts");
const { deleteMyData } = await import("./retention.ts");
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

function client() {
  let cookie = "";
  return async (path: string, body?: unknown) => {
    const res = await app.request(`http://campus.test${path}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!;
    return { status: res.status, body: (await res.json()) as any };
  };
}

async function student(member: boolean): Promise<string> {
  const [s] = await q<{ id: string }>(
    "INSERT INTO students (display_name, campus, bilt_member) VALUES ('Testref', 'nyu', $1) RETURNING id",
    [member],
  );
  return s!.id;
}
async function referralFrom(owner: string, property = "Sample Hall"): Promise<string> {
  const code = `TEST-${randomBytes(3).toString("hex").toUpperCase()}`;
  await q("INSERT INTO referrals (student_id, code, property) VALUES ($1, $2, $3)", [owner, code, property]);
  return code;
}

describe("non-students", () => {
  test("anyone can join; only students pick a campus", async () => {
    const r = await client()("/api/onboarding/start", { displayName: "Testnon", student: false, acceptPrivacyNotice: true });
    assert.equal(r.status, 200);
    const row = await one<{ campus: string | null; is_student: boolean }>("SELECT campus, is_student FROM students WHERE id = $1", [r.body.id]);
    assert.deepEqual(row, { campus: null, is_student: false });

    const noCampus = await client()("/api/onboarding/start", { displayName: "Teststu", acceptPrivacyNotice: true });
    assert.equal(noCampus.status, 400, "a student still picks a campus");
  });

  test("the database keeps campus and is_student consistent", async () => {
    await assert.rejects(
      q("INSERT INTO students (display_name, campus, is_student) VALUES ('Testx', NULL, true)"),
      /students_school_if_student/,
    );
    await assert.rejects(
      q("INSERT INTO students (display_name, campus, is_student) VALUES ('Testx', 'nyu', false)"),
      /students_school_if_student/,
    );
  });

  test("a non-student joins through a friend's invite link", async () => {
    const inviter = client();
    await inviter("/api/onboarding/start", { displayName: "Testinv", campus: "nyu", acceptPrivacyNotice: true });
    const { code } = (await inviter("/api/invites")).body;
    const friend = await client()("/api/onboarding/start", { displayName: "Testfr", student: false, acceptPrivacyNotice: true, ref: code });
    assert.equal(friend.body.invite, "joined");
    assert.equal((await inviter("/api/invites")).body.joined, 1);
  });
});

describe("Bilt member flag", () => {
  test("set at signup or later, and audited without personal data", async () => {
    const api = client();
    const r = await api("/api/onboarding/start", { displayName: "Testmem", campus: "nyu", biltMember: true, acceptPrivacyNotice: true });
    assert.equal(await isBiltMember(r.body.id), true);
    assert.equal((await api("/api/me")).body.student.bilt_member, true);

    const later = client();
    const r2 = await later("/api/onboarding/start", { displayName: "Testlate", campus: "nyu", acceptPrivacyNotice: true });
    assert.equal(await isBiltMember(r2.body.id), false);
    assert.equal((await later("/api/me/bilt-member", { member: true })).status, 200);
    assert.equal(await isBiltMember(r2.body.id), true);
    assert.equal((await later("/api/me/bilt-member", { member: "yes" })).status, 400);
    const log = await one<{ detail: unknown }>("SELECT detail FROM audit_log WHERE action = 'bilt_member.set' ORDER BY id DESC LIMIT 1");
    assert.deepEqual(log!.detail, { member: true });
  });
});

describe("housing referral (existing Bilt members only)", () => {
  test("only a Bilt member can create one", async () => {
    const api = client();
    await api("/api/onboarding/start", { displayName: "Testnot", campus: "nyu", acceptPrivacyNotice: true });
    const refused = await api("/api/referrals", { property: "Sample Hall" });
    assert.equal(refused.status, 409);
    assert.match(refused.body.error, /Bilt members/);
    await api("/api/me/bilt-member", { member: true });
    const ok = await api("/api/referrals", { property: "Sample Hall" });
    assert.equal(ok.status, 200);
    assert.match(ok.body.code, /^TESTNO-[0-9A-F]{6}$/);
  });

  test("a Bilt member accepts it once; the referrer sees it accepted", async () => {
    const referrer = client();
    await referrer("/api/onboarding/start", { displayName: "Testowner", campus: "nyu", biltMember: true, acceptPrivacyNotice: true });
    const { code } = (await referrer("/api/referrals", { property: "Sample Lofts" })).body;

    const preview = await client()(`/api/referrals/preview/${code}`);
    assert.deepEqual(preview.body, { property: "Sample Lofts", open: true }, "preview works without signing in");

    const friend = client();
    await friend("/api/onboarding/start", { displayName: "Testfriend", campus: "nyu", biltMember: true, acceptPrivacyNotice: true });
    assert.deepEqual((await friend("/api/referrals/accept", { code: code.toLowerCase() })).body, { result: "accepted" });
    assert.deepEqual((await friend("/api/referrals/accept", { code })).body, { result: "already_yours" });

    const mine = (await referrer("/api/referrals")).body.referrals[0];
    assert.equal(mine.status, "joined");
    assert.ok(mine.accepted_at);
    assert.equal((await client()(`/api/referrals/preview/${code}`)).body.open, false);
  });

  test("refused: not a Bilt member, own link, taken, unknown, not signed in", async () => {
    const owner = await student(true);
    const code = await referralFrom(owner);
    assert.equal(await acceptHousingReferral(await student(false), code), "not_bilt_member");
    assert.equal(await acceptHousingReferral(owner, code), "own_code");
    assert.equal(await acceptHousingReferral(await student(true), code), "accepted");
    assert.equal(await acceptHousingReferral(await student(true), code), "taken", "one code, one person");
    assert.equal(await acceptHousingReferral(await student(true), "NOPE-000000"), "unknown_code");
    assert.equal(await acceptHousingReferral(await student(true), "'; DROP TABLE referrals; --"), "unknown_code");
    assert.equal((await client()("/api/referrals/accept", { code })).status, 401);
    assert.equal(await housingReferralPreview("garbage"), null);
  });

  test("a non-member who joins Bilt can then accept", async () => {
    const code = await referralFrom(await student(true));
    const friend = await student(false);
    assert.equal(await acceptHousingReferral(friend, code), "not_bilt_member");
    await setBiltMember(friend, true);
    assert.equal(await acceptHousingReferral(friend, code), "accepted");
  });

  test("nobody can be referred to their own place, even by a direct insert", async () => {
    const owner = await student(true);
    await assert.rejects(
      q("INSERT INTO referrals (student_id, code, property, referred_student_id) VALUES ($1, 'SELF-000000', 'x', $1)", [owner]),
      /referrals_not_self/,
    );
  });

  test("if the friend deletes their data, the referral stays taken but no longer points at them", async () => {
    const owner = await student(true);
    const code = await referralFrom(owner);
    const friend = await student(true);
    await acceptHousingReferral(friend, code);
    await deleteMyData(friend);
    const row = await one<{ referred_student_id: string | null; accepted: boolean }>(
      "SELECT referred_student_id, accepted_at IS NOT NULL AS accepted FROM referrals WHERE code = $1",
      [code],
    );
    assert.deepEqual(row, { referred_student_id: null, accepted: true });
    assert.equal(await acceptHousingReferral(await student(true), code), "taken");
  });

  test("normalizeReferralCode", () => {
    assert.equal(normalizeReferralCode(" leo-1a2b3c "), "LEO-1A2B3C");
    for (const bad of ["", "LEO1A2B3C", "TOOLONGX-1A2B3C", "LEO-1A2B3", 7, null]) assert.equal(normalizeReferralCode(bad), null, String(bad));
  });
});
