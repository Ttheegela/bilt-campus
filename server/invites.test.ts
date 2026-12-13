// Invite links (migration 0003, server/invites.ts) against an in-memory Postgres with every migration applied.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
delete process.env.BILT_MODE;

const { useDatabase, closeDatabase, q, one } = await import("./db.ts");
const { inviteLinkFor, redeemInvite, inviteSummary, revokeInviteLink, normalizeInviteCode, inviteUrl } = await import("./invites.ts");
const { deleteMyData } = await import("./retention.ts");

const db = new NetlifyDB({ logger: () => {} });
before(async () => {
  useDatabase(await db.start());
  await db.applyMigrations(join(import.meta.dirname, "..", "netlify", "database", "migrations"));
});
after(async () => {
  await closeDatabase();
  await db.stop();
});

async function student(createdDaysAgo = 0): Promise<string> {
  const [s] = await q<{ id: string }>(
    `INSERT INTO students (display_name, campus, status, is_under_21, created_at)
     VALUES ('Testinvite', 'nyu', 'student_visa', false, now() - make_interval(days => $1)) RETURNING id`,
    [createdDaysAgo],
  );
  return s!.id;
}

describe("invite codes", () => {
  test("normalizeInviteCode accepts only BC- plus 8 hex characters", () => {
    assert.equal(normalizeInviteCode(" bc-1a2b3c4d "), "BC-1A2B3C4D");
    for (const bad of ["", "BC-1234567", "BC-123456789", "XX-1A2B3C4D", "BC-1A2B3C4G", 42, null, "BC-1A2B3C4D".repeat(5)]) {
      assert.equal(normalizeInviteCode(bad), null, String(bad));
    }
  });

  test("inviteUrl builds the /join link", () => {
    assert.equal(inviteUrl("https://campus.example", "BC-1A2B3C4D"), "https://campus.example/join?ref=BC-1A2B3C4D");
  });

  test("a student gets one stable code with no name in it", async () => {
    const id = await student();
    const code = await inviteLinkFor(id);
    assert.match(code!, /^BC-[0-9A-F]{8}$/);
    assert.ok(!code!.includes("TEST"));
    assert.equal(await inviteLinkFor(id), code, "asking again returns the same code");
    assert.equal(Number((await one<{ n: string }>("SELECT count(*) n FROM invite_links WHERE student_id = $1", [id]))!.n), 1);
  });

  test("parallel asks still make only one active link", async () => {
    const id = await student();
    const codes = await Promise.all(Array.from({ length: 5 }, () => inviteLinkFor(id)));
    assert.equal(new Set(codes).size, 1);
  });

  test("unknown or malformed students get no code", async () => {
    assert.equal(await inviteLinkFor("00000000-0000-4000-8000-000000000000"), null);
    assert.equal(await inviteLinkFor("not-a-uuid"), null);
  });
});

describe("joining through a link", () => {
  test("classmates join once each; the inviter sees a count, not names", async () => {
    const inviter = await student();
    const code = (await inviteLinkFor(inviter))!;
    const a = await student();
    const b = await student();
    assert.equal(await redeemInvite(a, code.toLowerCase()), "joined", "codes are case-insensitive");
    assert.equal(await redeemInvite(b, code), "joined");
    assert.equal(await redeemInvite(a, code), "already_joined");
    const summary = await inviteSummary(inviter);
    assert.deepEqual(summary, { code, joined: 2, joinedAllTime: 2 });
    assert.ok(!JSON.stringify(summary).includes("Testinvite"));
  });

  test("a student joins through only one link", async () => {
    const first = (await inviteLinkFor(await student()))!;
    const second = (await inviteLinkFor(await student()))!;
    const joiner = await student();
    assert.equal(await redeemInvite(joiner, first), "joined");
    assert.equal(await redeemInvite(joiner, second), "already_joined");
  });

  test("own, unknown, malformed and late codes are refused", async () => {
    const inviter = await student();
    const code = (await inviteLinkFor(inviter))!;
    assert.equal(await redeemInvite(inviter, code), "own_code");
    assert.equal(await redeemInvite(await student(), "BC-00000000"), "unknown_code");
    assert.equal(await redeemInvite(await student(), "'; DROP TABLE students; --"), "unknown_code");
    assert.equal(await redeemInvite(await student(2), code), "too_late", "only right after signing up");
    assert.equal(await redeemInvite("00000000-0000-4000-8000-000000000000", code), "unknown_student");
  });

  test("the database itself refuses joining through your own link", async () => {
    const id = await student();
    await inviteLinkFor(id);
    await assert.rejects(
      q("INSERT INTO invite_signups (student_id, invite_id) SELECT student_id, id FROM invite_links WHERE student_id = $1", [id]),
      /own invite link/,
    );
  });

  test("revoking turns the link off; the next ask makes a new one", async () => {
    const inviter = await student();
    const old = (await inviteLinkFor(inviter))!;
    assert.equal(await redeemInvite(await student(), old), "joined");
    assert.equal(await revokeInviteLink(inviter), true);
    assert.equal(await revokeInviteLink(inviter), false, "nothing left to revoke");
    assert.equal(await redeemInvite(await student(), old), "revoked");
    const fresh = (await inviteLinkFor(inviter))!;
    assert.notEqual(fresh, old);
    assert.deepEqual(await inviteSummary(inviter), { code: fresh, joined: 0, joinedAllTime: 1 });
  });

  test("audit rows carry no personal data", async () => {
    const rows = await q<{ detail: unknown }>("SELECT detail FROM audit_log WHERE action LIKE 'invite.%'");
    assert.ok(rows.length >= 3);
    for (const r of rows) assert.deepEqual(r.detail, {});
  });
});

describe("delete my data", () => {
  test("deleting the inviter removes their link and its signups; the classmates' accounts stay", async () => {
    const inviter = await student();
    const code = (await inviteLinkFor(inviter))!;
    const a = await student();
    assert.equal(await redeemInvite(a, code), "joined");
    const result = await deleteMyData(inviter);
    assert.equal(result!.removed.inviteLinks, 1);
    assert.equal(result!.removed.inviteSignups, 1);
    assert.equal(Number((await one<{ n: string }>("SELECT count(*) n FROM students WHERE id = $1", [a]))!.n), 1);
    assert.equal(await redeemInvite(await student(), code), "unknown_code");
  });

  test("deleting a classmate removes the record of whose link they used", async () => {
    const inviter = await student();
    const code = (await inviteLinkFor(inviter))!;
    const a = await student();
    await redeemInvite(a, code);
    const result = await deleteMyData(a);
    assert.equal(result!.removed.inviteSignups, 1);
    assert.equal(result!.removed.inviteLinks, 0);
    assert.equal((await inviteSummary(inviter)).joined, 0);
  });
});

describe("API: GET /api/invites and onboarding with ref", () => {
  test("a classmate signs up through the link and the inviter's count goes up", async () => {
    const { app } = await import("./app.ts");
    const client = () => {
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
    };
    const inviter = client();
    assert.equal((await inviter("/api/invites")).status, 401, "needs a session");
    await inviter("/api/onboarding/start", { displayName: "Testinviter", campus: "nyu", acceptPrivacyNotice: true });
    const mine = await inviter("/api/invites");
    assert.equal(mine.status, 200);
    assert.match(mine.body.code, /^BC-[0-9A-F]{8}$/);
    assert.equal(mine.body.path, `/join?ref=${mine.body.code}`);
    assert.equal(mine.body.joined, 0);

    const friend = client();
    const start = await friend("/api/onboarding/start", { displayName: "Testfriend", campus: "nyu", acceptPrivacyNotice: true, ref: mine.body.code });
    assert.equal(start.status, 200);
    assert.equal(start.body.invite, "joined");
    assert.equal((await inviter("/api/invites")).body.joined, 1);

    const noRef = await client()("/api/onboarding/start", { displayName: "Testplain", campus: "nyu", acceptPrivacyNotice: true });
    assert.equal(noRef.body.invite, null);
    const badRef = await client()("/api/onboarding/start", { displayName: "Testbad", campus: "nyu", acceptPrivacyNotice: true, ref: "nope" });
    assert.equal(badRef.status, 200, "a bad code never blocks onboarding");
    assert.equal(badRef.body.invite, "unknown_code");
  });
});
