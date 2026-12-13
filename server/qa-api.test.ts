// QA: session checks, cross-student isolation, onboarding, card edge cases and delete-my-data, through the HTTP API
// against an in-memory Postgres with the production migrations (same setup as api.test.ts).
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

const db = new NetlifyDB({ logger: () => {} });

before(async () => {
  useDatabase(await db.start());
  await db.applyMigrations(join(import.meta.dirname, "..", "netlify", "database", "migrations"));
});
after(async () => {
  await closeDatabase();
  await db.stop();
});

type Res = { status: number; body: any; setCookie: string | null };

/** Cookie-keeping client around app.request. `cookie` can be read or replaced to replay or forge a session. */
function client(cookie = "") {
  const call = async (path: string, init: { method?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {}): Promise<Res> => {
    const res = await app.request(path, {
      method: init.method ?? (init.body !== undefined || init.raw !== undefined ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(call.cookie ? { cookie: call.cookie } : {}), ...init.headers },
      body: init.raw ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) call.cookie = setCookie.split(";")[0]!;
    const text = await res.text();
    let body: any = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: res.status, body, setCookie };
  };
  call.cookie = cookie;
  return call;
}

async function onboard(name: string, opts: { campus?: string; status?: string; sampleSet?: string; pledge?: boolean; biltMember?: boolean } = {}) {
  const api = client();
  const start = await api("/api/onboarding/start", {
    body: { displayName: name, campus: opts.campus ?? "nyu", acceptPrivacyNotice: true, biltMember: opts.biltMember },
  });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  if (opts.status) assert.equal((await api("/api/onboarding/status", { body: { status: opts.status } })).status, 200);
  if (opts.sampleSet) assert.equal((await api("/api/onboarding/documents", { body: { sampleSet: opts.sampleSet } })).status, 200);
  if (opts.pledge) assert.equal((await api("/api/consents", { body: { type: "deposit_pledge", accepted: true } })).status, 200);
  return { api, id: start.body.id as string };
}

// Every route behind requireStudent (plus DELETE /api/me, which checks the session itself).
const STUDENT_ROUTES: [method: string, path: string, body?: unknown][] = [
  ["POST", "/api/onboarding/status", { status: "student_visa" }],
  ["POST", "/api/onboarding/documents", { sampleSet: "f1-student" }],
  ["POST", "/api/consents", { type: "deposit_pledge", accepted: true }],
  ["POST", "/api/card/apply", { depositCents: 50000 }],
  ["GET", "/api/card/status"],
  ["GET", "/api/me"],
  ["DELETE", "/api/me"],
  ["POST", "/api/me/bilt-member", { member: true }],
  ["GET", "/api/passport"],
  ["POST", `/api/passport/items/${randomUUID()}/dispute`, { note: "wrong" }],
  ["POST", "/api/passport/shares", { recipient: "Leasing office" }],
  ["DELETE", `/api/passport/shares/${randomUUID()}`],
  ["GET", "/api/invites"],
  ["GET", "/api/referrals"],
  ["POST", "/api/referrals", { property: "Sample Hall" }],
  ["POST", "/api/referrals/accept", { code: "LEO-ABC123" }],
  ["POST", "/api/ratings", { propertyManager: "Sample PM", repairsWithin7Days: true, depositReturnedWithin30Days: true }],
];

describe("every student route needs a valid session", () => {
  const cases: [label: string, cookie: () => Promise<string>][] = [
    ["no cookie", async () => ""],
    ["garbage cookie", async () => "bc_session=not-a-session"],
    ["unsigned student id", async () => `bc_session=${(await onboard("Unsigned")).id}`],
    [
      "another student's signature on my id",
      async () => {
        const a = await onboard("Sig A");
        const b = await onboard("Sig B");
        const sig = decodeURIComponent(a.api.cookie.split("=").slice(1).join("=")).split(".").pop();
        return `bc_session=${encodeURIComponent(`${b.id}.${sig}`)}`;
      },
    ],
    [
      "valid cookie of a deleted student",
      async () => {
        const { api } = await onboard("Deleted");
        const saved = api.cookie;
        assert.equal((await api("/api/me", { method: "DELETE" })).status, 200);
        return saved;
      },
    ],
  ];
  for (const [label, makeCookie] of cases) {
    test(`401 with ${label}`, async () => {
      const api = client(await makeCookie());
      for (const [method, path, body] of STUDENT_ROUTES) {
        const r = await api(path, { method, body });
        assert.equal(r.status, 401, `${method} ${path} -> ${r.status} ${JSON.stringify(r.body)}`);
        assert.deepEqual(Object.keys(r.body), ["error"], `${method} ${path} returns only an error`);
      }
    });
  }

  test("a rejected request changes nothing in the database", async () => {
    const before = await q<{ n: number }>("SELECT count(*)::int AS n FROM secured_cards");
    await client()("/api/card/apply", { body: { depositCents: 50000 } });
    await client()("/api/passport/shares", { body: { recipient: "x" } });
    assert.deepEqual(await q("SELECT count(*)::int AS n FROM secured_cards"), before);
  });
});

describe("no route returns another student's data", () => {
  test("two students: each sees only their own profile, card, passport, referrals and invite link", async () => {
    const a = await onboard("Amara", { status: "student_visa", sampleSet: "f1-student", pledge: true, biltMember: true });
    const b = await onboard("Bilal", { campus: "rutgers-nb", status: "us_citizen", sampleSet: "us-student" });

    assert.equal((await a.api("/api/card/apply", { body: { depositCents: 75000, hasIndependentIncome: true } })).body.status, "approved");
    const aPassport = (await a.api("/api/passport")).body;
    const aItem = aPassport.items[0];
    assert.equal((await a.api(`/api/passport/items/${aItem.id}/dispute`, { body: { note: "Amara's own note" } })).status, 200);
    const aShare = (await a.api("/api/passport/shares", { body: { recipient: "Amara's landlord" } })).body;
    const aRef = (await a.api("/api/referrals", { body: { property: "Amara Hall" } })).body;
    const aInvite = (await a.api("/api/invites")).body;

    // Profile
    const bMe = (await b.api("/api/me")).body;
    assert.equal(bMe.student.display_name, "Bilal");
    assert.equal(bMe.card, null);
    assert.equal(bMe.identityChecks.length, 1);
    assert.equal(bMe.identityChecks[0].docType, "us_drivers_license");
    assert.ok(!JSON.stringify(bMe).includes("Amara"));

    // Card
    assert.ok(!(await b.api("/api/card/status")).body.card);

    // Passport: own items only, and A's item and share can't be touched
    const bPassport = (await b.api("/api/passport")).body;
    const aIds = new Set(aPassport.items.map((i: { id: string }) => i.id));
    assert.ok(bPassport.items.every((i: { id: string }) => !aIds.has(i.id)));
    assert.equal(bPassport.shares.length, 0);
    assert.ok(!JSON.stringify(bPassport).includes("Amara"));
    assert.equal((await b.api(`/api/passport/items/${aItem.id}/dispute`, { body: { note: "Bilal overwrites" } })).status, 404);
    const [stored] = await q<{ dispute_note: string }>("SELECT dispute_note FROM rental_passport_items WHERE id = $1", [aItem.id]);
    assert.equal(stored!.dispute_note, "Amara's own note");
    assert.equal((await b.api(`/api/passport/shares/${aShare.id}`, { method: "DELETE" })).status, 404);
    assert.equal((await client()(`/api/passport/shared/${aShare.token}`)).status, 200, "A's share still works");

    // Referrals and invites
    const bRefs = (await b.api("/api/referrals")).body;
    assert.ok(!bRefs.referrals.some((r: { code: string }) => r.code === aRef.code));
    const bInvite = (await b.api("/api/invites")).body;
    assert.notEqual(bInvite.code, aInvite.code);
  });

  test("malformed ids in paths are a 4xx, never a 500 (BUG-04, fixed in c378fdb)", async () => {
    const { api } = await onboard("Malformed");
    for (const [method, path] of [
      ["POST", "/api/passport/items/not-a-uuid/dispute"],
      ["DELETE", "/api/passport/shares/not-a-uuid"],
      ["GET", "/api/passport/shared/'%20OR%201=1--"],
    ] as const) {
      const r = await api(path, { method, body: method === "POST" ? { note: "x" } : undefined });
      assert.ok(r.status >= 400 && r.status < 500, `${method} ${path} -> ${r.status}`);
    }
  });
});

describe("onboarding: start", () => {
  const ok = { displayName: "Ana", campus: "nyu", acceptPrivacyNotice: true };
  test("rejects bad input with a 400 and a message", async () => {
    const api = client();
    for (const body of [
      { ...ok, displayName: "" },
      { ...ok, displayName: "   " },
      { ...ok, displayName: "x".repeat(41) },
      { ...ok, campus: undefined },
      { ...ok, campus: "harvard" },
      { ...ok, acceptPrivacyNotice: false },
      { ...ok, acceptPrivacyNotice: "true" },
      { ...ok, acceptPrivacyNotice: undefined },
    ]) {
      const r = await api("/api/onboarding/start", { body });
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(typeof r.body.error, "string");
      assert.equal(r.setCookie, null, "no session on a failed start");
    }
    assert.equal((await api("/api/onboarding/start", { raw: "{not json" })).status, 400);
  });

  test("a 40-character name is accepted; the session cookie is HttpOnly, SameSite=Lax, path /", async () => {
    const r = await client()("/api/onboarding/start", { body: { ...ok, displayName: "x".repeat(40) } });
    assert.equal(r.status, 200);
    assert.match(r.setCookie!, /bc_session=/);
    assert.match(r.setCookie!, /HttpOnly/i);
    assert.match(r.setCookie!, /SameSite=Lax/i);
    assert.match(r.setCookie!, /Path=\//i);
  });

  test("the privacy notice consent is recorded with its version", async () => {
    const { id } = await onboard("Consent");
    const rows = await q<{ type: string; version: string }>("SELECT type, version FROM consents WHERE student_id = $1", [id]);
    assert.deepEqual(rows, [{ type: "privacy_notice", version: "2026-12-12" }]);
  });

  test("a body over 32 KB is refused with 413 (BUG-05, fixed in c378fdb)", async () => {
    const r = await client()("/api/onboarding/start", { body: { ...ok, displayName: "x".repeat(40 * 1024) } });
    assert.equal(r.status, 413);
  });
});

describe("onboarding: status and documents", () => {
  test("each status routes to the right documents; anything else is a 400", async () => {
    const { api } = await onboard("Status");
    for (const [status, docs] of [
      ["us_citizen", ["government_id"]],
      ["permanent_resident", ["government_id"]],
      ["other", ["government_id"]],
      ["student_visa", ["passport", "i20"]],
    ] as const) {
      assert.deepEqual((await api("/api/onboarding/status", { body: { status } })).body.documents, docs);
    }
    for (const status of ["", "F-1", "STUDENT_VISA", null, 1]) {
      assert.equal((await api("/api/onboarding/status", { body: { status } })).status, 400, String(status));
    }
  });

  test("documents before the status question is a 409; wrong set for the status is a 400", async () => {
    const { api } = await onboard("Docs");
    assert.equal((await api("/api/onboarding/documents", { body: { sampleSet: "f1-student" } })).status, 409);
    await api("/api/onboarding/status", { body: { status: "us_citizen" } });
    assert.equal((await api("/api/onboarding/documents", { body: { sampleSet: "f1-student" } })).status, 400);
    assert.equal((await api("/api/onboarding/documents", { body: { sampleSet: "nope" } })).status, 400);
  });

  test("F-1: verified, over 21, status re-check on the I-20 end date, numbers masked everywhere", async () => {
    const { api, id } = await onboard("Fatima", { status: "student_visa" });
    const r = await api("/api/onboarding/documents", { body: { sampleSet: "f1-student" } });
    assert.equal(r.body.verified, true);
    const s = await one<{ is_under_21: boolean; status_recheck_on: string }>(
      "SELECT is_under_21, to_char(status_recheck_on, 'YYYY-MM-DD') AS status_recheck_on FROM students WHERE id = $1",
      [id],
    );
    assert.equal(s!.is_under_21, false);
    assert.equal(s!.status_recheck_on, "2028-05-31");
    const me = JSON.stringify((await api("/api/me")).body);
    for (const full of ["L898902C3", "N0012345678"]) {
      assert.ok(!JSON.stringify(r.body).includes(full) && !me.includes(full), `${full} is masked`);
    }
  });

  test("U.S. under-21 sample sets is_under_21 and no re-check date", async () => {
    const { id } = await onboard("Jordan", { campus: "rutgers-nb", status: "us_citizen", sampleSet: "us-student" });
    const s = await one<{ is_under_21: boolean; status_recheck_on: string | null }>("SELECT is_under_21, status_recheck_on FROM students WHERE id = $1", [id]);
    assert.deepEqual({ ...s }, { is_under_21: true, status_recheck_on: null });
  });

  test("the public sample-document list never shows a full document number", async () => {
    const r = await client()("/api/onboarding/sample-documents");
    assert.equal(r.status, 200);
    for (const full of ["L898902C3", "N0012345678", "S00000000000000"]) assert.ok(!JSON.stringify(r.body).includes(full), full);
  });
});

describe("onboarding: consents", () => {
  test("unknown type is a 400; accept, withdraw and accept again", async () => {
    const { api } = await onboard("Consents");
    assert.equal((await api("/api/consents", { body: { type: "marketing", accepted: true } })).status, 400);
    const active = async () => (await api("/api/me")).body.consents.map((c: { type: string }) => c.type).sort();

    await api("/api/consents", { body: { type: "rent_reporting", accepted: true } });
    assert.deepEqual(await active(), ["privacy_notice", "rent_reporting"]);
    await api("/api/consents", { body: { type: "rent_reporting", accepted: false } });
    assert.deepEqual(await active(), ["privacy_notice"]);
    await api("/api/consents", { body: { type: "rent_reporting", accepted: true } });
    assert.deepEqual(await active(), ["privacy_notice", "rent_reporting"]);
  });

  test("a withdrawn deposit pledge means the next application is declined", async () => {
    const { api } = await onboard("Pledge", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    assert.equal((await api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } })).body.status, "approved");
    await api("/api/consents", { body: { type: "deposit_pledge", accepted: false } });
    const d = (await api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } })).body;
    assert.equal(d.status, "declined");
    assert.match(d.reasons[0], /1026\.12\(d\)/);
  });
});

describe("card engine through the API", () => {
  test("deposit minimum and maximum, inclusive", async () => {
    const { api } = await onboard("Deposit", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    for (const [depositCents, status] of [
      [19_999, "declined"],
      [20_000, "approved"],
      [200_000, "approved"],
      [200_001, "declined"],
      [20_000.5, "declined"],
      [null, "declined"],
      [undefined, "declined"],
      ["abc", "declined"],
      [true, "declined"],
    ] as const) {
      const d = await api("/api/card/apply", { body: { depositCents, hasIndependentIncome: true } });
      assert.equal(d.status, 200, `${depositCents}: ${JSON.stringify(d.body)}`);
      assert.equal(d.body.status, status, `deposit ${depositCents}`);
      if (status === "approved") assert.equal(d.body.limitCents, depositCents);
      else assert.equal(d.body.limitCents, 0);
    }
  });

  test("negative or huge deposits are declined, not a 500 (BUG-03, fixed in c378fdb)", async () => {
    const { api } = await onboard("BadDeposit", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    for (const depositCents of [-50_000, 3_000_000_000, 1e308]) {
      const d = await api("/api/card/apply", { body: { depositCents } });
      assert.equal(d.status, 200, `${depositCents}: ${JSON.stringify(d.body)}`);
      assert.equal(d.body.status, "declined");
    }
  });

  test("under 21: declined alone, approved with own income or a cosigner", async () => {
    const { api } = await onboard("Under21", { campus: "rutgers-nb", status: "us_citizen", sampleSet: "us-student", pledge: true });
    assert.equal((await api("/api/card/apply", { body: { depositCents: 30000 } })).body.status, "declined");
    const income = (await api("/api/card/apply", { body: { depositCents: 30000, hasIndependentIncome: true } })).body;
    assert.equal(income.status, "approved");
    assert.ok(income.reasons.includes("Under 21: approved on your own income or assets."));
    const both = (await api("/api/card/apply", { body: { depositCents: 30000, hasIndependentIncome: true, hasCosigner21: true } })).body;
    assert.equal(both.status, "approved");
    // Truthy non-booleans don't count as income or a cosigner.
    assert.equal((await api("/api/card/apply", { body: { depositCents: 30000, hasIndependentIncome: "yes", hasCosigner21: 1 } })).body.status, "declined");
  });

  test("over 21 without income or a cosigner is declined with the Reg Z 1026.51(a) reason", async () => {
    const { api } = await onboard("NoIncome", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    const d = (await api("/api/card/apply", { body: { depositCents: 50000 } })).body;
    assert.equal(d.status, "declined");
    assert.match(d.reasons[0], /1026\.51\(a\)/);
  });

  test("no documents yet: declined for identity, not approved on a missing age", async () => {
    const { api } = await onboard("NoDocs", { pledge: true });
    const d = (await api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } })).body;
    assert.equal(d.status, "declined");
    assert.match(d.reasons[0], /identity/i);
  });

  test("re-applying keeps exactly one approved card", async () => {
    const { api, id } = await onboard("Twice", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    await api("/api/card/apply", { body: { depositCents: 30000, hasIndependentIncome: true } });
    await api("/api/card/apply", { body: { depositCents: 90000, hasIndependentIncome: true } });
    const approved = await q("SELECT limit_cents FROM secured_cards WHERE student_id = $1 AND status = 'approved'", [id]);
    assert.deepEqual(approved, [{ limit_cents: 90000 }]);
    assert.equal((await api("/api/card/status")).body.card.limit_cents, 90000);
  });

  test("parallel applications (double tap) still leave one approved card (BUG-11, fixed in bc48b98)", async () => {
    const { api, id } = await onboard("DoubleTap", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    const results = await Promise.all(Array.from({ length: 5 }, () => api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } })));
    assert.ok(results.every((r) => r.status === 200 && r.body.status === "approved"));
    const approved = await q("SELECT 1 FROM secured_cards WHERE student_id = $1 AND status = 'approved'", [id]);
    assert.equal(approved.length, 1, `${approved.length} approved cards for one student`);
  });

  test("an approved card followed by a declined re-application: /api/me and /api/card/status agree (BUG-06, fixed in c378fdb)", async () => {
    const { api } = await onboard("Mixed", { status: "student_visa", sampleSet: "f1-student", pledge: true });
    await api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } });
    await api("/api/card/apply", { body: { depositCents: 5 } });
    const me = (await api("/api/me")).body.card;
    const status = (await api("/api/card/status")).body.card;
    assert.equal(me.status, status.status);
  });
});

describe("delete my data through the API", () => {
  test("deletes, clears the cookie, and the old cookie no longer works anywhere", async () => {
    const { api, id } = await onboard("Delete", { status: "student_visa", sampleSet: "f1-student", pledge: true, biltMember: true });
    await api("/api/card/apply", { body: { depositCents: 50000, hasIndependentIncome: true } });
    await api("/api/passport");
    const share = (await api("/api/passport/shares", { body: { recipient: "Landlord" } })).body;
    await api("/api/referrals", { body: { property: "Delete Hall" } });
    const oldCookie = api.cookie;

    const del = await api("/api/me", { method: "DELETE" });
    assert.equal(del.status, 200);
    assert.equal(del.body.deleted, true);
    assert.equal(del.body.keptCipRecord, true);
    assert.match(del.setCookie!, /bc_session=;|Max-Age=0|Expires=Thu, 01 Jan 1970/i, "cookie cleared");

    const replay = client(oldCookie);
    assert.equal((await replay("/api/me")).status, 401);
    assert.equal((await replay("/api/me", { method: "DELETE" })).status, 401);
    assert.equal((await client()(`/api/passport/shared/${share.token}`)).status, 404, "share link dies with the data");

    for (const table of ["students", "consents", "rental_passport_items", "passport_shares", "referrals"]) {
      const col = table === "students" ? "id" : "student_id";
      assert.equal((await q(`SELECT 1 FROM ${table} WHERE ${col} = $1`, [id])).length, 0, `${table} has no rows for the student`);
    }
    const kept = await q<{ n: number }>("SELECT count(*)::int AS n FROM secured_cards WHERE student_id IS NULL AND status = 'closed'");
    assert.ok(kept[0]!.n >= 1, "open card closed, decision kept and detached");
  });

  test("the same browser can start over after deleting", async () => {
    const { api } = await onboard("Again");
    await api("/api/me", { method: "DELETE" });
    const r = await api("/api/onboarding/start", { body: { displayName: "Again", campus: "nyu", acceptPrivacyNotice: true } });
    assert.equal(r.status, 200);
    assert.equal((await api("/api/me")).status, 200);
  });
});

describe("any school (#17, F10)", () => {
  const start = (body: Record<string, unknown>) =>
    client()("/api/onboarding/start", { body: { displayName: "Schooler", acceptPrivacyNotice: true, ...body } });

  test("a school outside the sample-partner areas is stored with its coordinates and no campus", async () => {
    const api = client();
    const r = await api("/api/onboarding/start", {
      body: { displayName: "Buckeye", acceptPrivacyNotice: true, school: { name: "The Ohio State University", lat: 40.0067, lon: -83.0305 } },
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const row = await one<{ campus: string | null; school_name: string; school_lat: number }>("SELECT campus, school_name, school_lat FROM students WHERE id = $1", [r.body.id]);
    assert.deepEqual({ ...row }, { campus: null, school_name: "The Ohio State University", school_lat: 40.0067 });
    const me = (await api("/api/me")).body;
    assert.equal(me.student.school_name, "The Ohio State University");
    // The rest of the app works for a student with no sample-partner campus.
    assert.equal((await api("/api/passport")).status, 200);
    assert.equal((await api("/api/card/status")).status, 200);
    assert.equal((await api("/api/invites")).status, 200);
  });

  test("a school inside a sample-partner area gets that campus", async () => {
    const r = await start({ school: { name: "New York University", lat: 40.7295, lon: -73.9965 } });
    assert.equal(r.status, 200);
    const row = await one<{ campus: string }>("SELECT campus FROM students WHERE id = $1", [r.body.id]);
    assert.equal(row!.campus, "nyu");
  });

  test("the older { campus } body still works", async () => {
    const r = await start({ campus: "rutgers-nb" });
    assert.equal(r.status, 200);
    const row = await one<{ school_name: string }>("SELECT school_name FROM students WHERE id = $1", [r.body.id]);
    assert.equal(row!.school_name, "Rutgers University–New Brunswick");
  });

  test("a malformed school is a 400, never a 500", async () => {
    for (const school of [
      { name: "", lat: 40, lon: -83 },
      { name: "x".repeat(121), lat: 40, lon: -83 },
      { name: "Somewhere College", lat: 999, lon: -83 },
      { name: "Somewhere College", lat: 40, lon: "west" },
      { name: "Somewhere College" },
      "Ohio State",
      null,
    ]) {
      const r = await start({ school });
      assert.equal(r.status, 400, `${JSON.stringify(school)} -> ${r.status} ${JSON.stringify(r.body)}`);
    }
  });
});
