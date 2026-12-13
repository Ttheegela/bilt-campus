// QA: sign-in (F13 in #19) and the admin API. In-process, recorded mode, an in-memory Postgres with every migration,
// and only fictional numbers and addresses. Checks the skeptic's three asks, then new user, returning user, sign out,
// and two browsers that must never see each other's data.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";

process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(32).toString("base64");
process.env.ADMIN_EMAILS = "ops@bilt.test, second@bilt.test";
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

/** A browser: keeps every cookie the server sets, by name. */
function browser() {
  const jar = new Map<string, string>();
  const call = async (path: string, body?: unknown, method = body ? "POST" : "GET") => {
    const res = await app.request(path, {
      method,
      headers: { "content-type": "application/json", ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const [k, ...v] = pair!.split("=");
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) || v.join("=") === "") jar.delete(k!);
      else jar.set(k!, v.join("="));
    }
    return { status: res.status, body: (await res.json()) as any };
  };
  return call;
}

async function joined(name: string) {
  const b = browser();
  const r = await b("/api/onboarding/start", { displayName: name, campus: "nyu", acceptPrivacyNotice: true });
  assert.equal(r.status, 200);
  return { b, id: r.body.id as string };
}

/** Saves a fictional 555-01xx phone login for the browser's student and returns the number. */
let next = 100;
async function savePhone(b: ReturnType<typeof browser>) {
  const phone = `+1 212 555 0${next++}`;
  const start = await b("/api/auth/phone/start", { phone });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  const v = await b("/api/auth/phone/verify", { phone, code: start.body.demoCode });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return phone;
}

describe("skeptic's asks (F13)", () => {
  test("1. a code is only handed out for the fictional 555-01xx demo numbers", { todo: "F13-1: phone/start returns a working demoCode for any U.S. number (app.ts phone/start)" }, async () => {
    const r = await browser()("/api/auth/phone/start", { phone: "+1 212 555 1234" });
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.demoCode, undefined);
  });

  test("1b. so nobody can sign in to a student who saved a real-looking number", { todo: "F13-1: anyone can request the code for any number and read it from the response" }, async () => {
    const { b } = await joined("Victim");
    const phone = "+1 917 555 1234"; // not 555-01xx
    const start = await b("/api/auth/phone/start", { phone });
    if (start.status === 200) await b("/api/auth/phone/verify", { phone, code: start.body.demoCode });
    const attacker = browser();
    const s = await attacker("/api/auth/phone/start", { phone });
    const v = s.status === 200 ? await attacker("/api/auth/phone/verify", { phone, code: s.body.demoCode }) : s;
    assert.notEqual(v.status, 200, "an attacker signed in to the victim's account");
  });

  test("2a. signing up with an ADMIN_EMAILS address without a student cookie is refused", { todo: "F13-2: email/signup creates an admin login for anyone who knows an ADMIN_EMAILS address" }, async () => {
    const r = await browser()("/api/auth/email/signup", { email: "ops@bilt.test", password: "attacker-chosen-1" });
    assert.equal(r.status, 403, JSON.stringify(r.body));
    assert.equal((await q("SELECT 1 FROM accounts WHERE email = 'ops@bilt.test'")).length, 0);
  });

  test("2b. ...and with a student cookie too", { todo: "F13-2: a student can save an ADMIN_EMAILS address as their login and become admin" }, async () => {
    const { b } = await joined("Sneaky");
    const r = await b("/api/auth/email/signup", { email: "SECOND@bilt.test", password: "attacker-chosen-1" });
    assert.equal(r.status, 403, JSON.stringify(r.body));
    assert.equal((await b("/api/admin/overview")).status, 404);
  });

  test("3. an ordinary student gets 404 from every admin route", async () => {
    const { b } = await joined("Ordinary");
    await b("/api/auth/email/signup", { email: "ordinary@student.test", password: "student-pass-1" });
    assert.equal((await b("/api/admin/overview")).status, 404);
    assert.equal((await b("/api/admin/demo-data", {})).status, 404);
    assert.equal((await browser()("/api/admin/overview")).status, 404, "signed out");
  });
});

describe("sign-in flows", () => {
  test("new user: joins, saves a phone login; /api/auth/me shows it masked", async () => {
    const { b } = await joined("Newuser");
    const phone = await savePhone(b);
    const me = (await b("/api/auth/me")).body;
    assert.equal(me.student, true);
    assert.equal(me.account.phone, true);
    assert.ok(!JSON.stringify(me).includes(phone.replace(/\D/g, "").slice(-7)), "number is masked");
  });

  test("returning user: a second device signs in with the phone and gets the same student", async () => {
    const { b, id } = await joined("Returning");
    const phone = await savePhone(b);
    const device2 = browser();
    const start = await device2("/api/auth/phone/start", { phone });
    const v = await device2("/api/auth/phone/verify", { phone, code: start.body.demoCode });
    assert.equal(v.status, 200);
    assert.equal((await device2("/api/me")).body.student.display_name, "Returning");
    assert.ok((await q("SELECT 1 FROM accounts WHERE student_id = $1", [id])).length === 1);
  });

  test("email login: wrong password is a 401 with the same message as an unknown email", async () => {
    const { b } = await joined("Emailer");
    assert.equal((await b("/api/auth/email/signup", { email: "emailer@student.test", password: "right-pass-1" })).status, 200);
    const wrong = await browser()("/api/auth/email/signin", { email: "emailer@student.test", password: "wrong-pass-1" });
    const unknown = await browser()("/api/auth/email/signin", { email: "nobody@student.test", password: "wrong-pass-1" });
    assert.deepEqual([wrong.status, unknown.status], [401, 401]);
    assert.equal(wrong.body.error, unknown.body.error);
    const right = browser();
    assert.equal((await right("/api/auth/email/signin", { email: "emailer@student.test", password: "right-pass-1" })).status, 200);
    assert.equal((await right("/api/me")).body.student.display_name, "Emailer");
  });

  test("sign out: both cookies cleared, student routes 401 afterwards", async () => {
    const { b } = await joined("Signout");
    await savePhone(b);
    assert.equal((await b("/api/auth/signout", {})).status, 200);
    assert.equal((await b("/api/me")).status, 401);
    assert.equal((await b("/api/auth/me")).body.account, undefined);
  });

  test("five wrong codes lock the code", async () => {
    const b = browser();
    const phone = "+1 212 555 0199";
    await b("/api/auth/phone/start", { phone });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await b("/api/auth/phone/verify", { phone, code: "000000" })).status);
    assert.deepEqual(statuses.slice(0, 5), [400, 400, 400, 400, 400]);
    assert.equal(statuses[5], 429);
  });
});

describe("two browsers never see each other's data", () => {
  test("two signed-in students in two tabs each see only their own profile, card and passport", async () => {
    const a = await joined("Tabone");
    const b = await joined("Tabtwo");
    await savePhone(a.b);
    await b.b("/api/auth/email/signup", { email: "tabtwo@student.test", password: "tabtwo-pass-1" });
    await a.b("/api/passport/shares", { recipient: "Tabone's landlord" });
    const meA = JSON.stringify((await a.b("/api/me")).body);
    const meB = JSON.stringify((await b.b("/api/me")).body);
    assert.ok(meA.includes("Tabone") && !meA.includes("Tabtwo"));
    assert.ok(meB.includes("Tabtwo") && !meB.includes("Tabone"));
    assert.equal((await b.b("/api/passport")).body.shares.length, 0);
    const authB = JSON.stringify((await b.b("/api/auth/me")).body);
    assert.ok(authB.includes("Email") && !authB.includes("Phone"), authB);
  });
});
