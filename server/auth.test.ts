// Sign-in (phone + one-time code, email + password) and the admin dashboard, against a real (in-memory) Postgres
// with the production migrations.
import { after, before, test } from "node:test";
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
const { normalizePhone, hashPassword, verifyPassword } = await import("./auth.ts");

const db = new NetlifyDB({ logger: () => {} });
before(async () => {
  useDatabase(await db.start());
  await db.applyMigrations(join(import.meta.dirname, "..", "netlify", "database", "migrations"));
});
after(async () => {
  await closeDatabase();
  await db.stop();
});

/** A browser: keeps its cookies across requests. */
function browser() {
  const jar = new Map<string, string>();
  return async (path: string, body?: unknown, method = body === undefined ? "GET" : "POST") => {
    const res = await app.request(path, {
      method,
      headers: { "content-type": "application/json", cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Netlify's function runtime keeps only one Set-Cookie per response, so no route may send two.
    assert.ok(res.headers.getSetCookie().length <= 1, `${path} sent ${res.headers.getSetCookie().length} cookies`);
    for (const set of res.headers.getSetCookie()) {
      const [pair] = set.split(";");
      const [k, ...v] = pair!.split("=");
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(set)) jar.delete(k!);
      else jar.set(k!, v.join("="));
    }
    return { status: res.status, body: (await res.json()) as any };
  };
}
const join_ = (b: ReturnType<typeof browser>, name: string) => b("/api/onboarding/start", { displayName: name, campus: "nyu", acceptPrivacyNotice: true });
async function phoneSignIn(b: ReturnType<typeof browser>, phone: string) {
  const start = await b("/api/auth/phone/start", { phone });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  return b("/api/auth/phone/verify", { phone, code: start.body.demoCode });
}

test("phone numbers and passwords", async () => {
  assert.equal(normalizePhone("(212) 555-0101"), "+12125550101");
  assert.equal(normalizePhone("+1 212 555 0101"), "+12125550101");
  assert.equal(normalizePhone("555-0101"), null);
  assert.equal(normalizePhone("+44 20 7946 0000"), null);
  const h = await hashPassword("correct horse");
  assert.ok(h.startsWith("scrypt$") && !h.includes("correct horse"));
  assert.equal(await verifyPassword("correct horse", h), true);
  assert.equal(await verifyPassword("wrong horse", h), false);
});

test("phone: save the login on one device, sign in with a code on another, same student", async () => {
  const phone = "(917) 555-0123";
  assert.equal((await phoneSignIn(browser(), phone)).status, 404, "an unknown number can't sign in");

  const laptop = browser();
  await join_(laptop, "Leila");
  const saved = await phoneSignIn(laptop, phone);
  assert.equal(saved.status, 200);
  assert.equal((await laptop("/api/auth/me")).body.account.login, "Phone •••• 0123");

  const phoneApp = browser();
  assert.equal((await phoneApp("/api/me")).status, 401);
  assert.equal((await phoneSignIn(phoneApp, "9175550123")).status, 200);
  assert.equal((await phoneApp("/api/me")).body.student.display_name, "Leila");

  const [row] = await q<{ code_hash: string }>("SELECT count(*)::int AS n FROM otp_codes WHERE phone = '+19175550123'");
  assert.equal((row as any).n, 0, "a used code is deleted");
  const audit = JSON.stringify(await q("SELECT detail FROM audit_log WHERE action = 'auth.sign_in'"));
  assert.ok(!audit.includes("555"), "no phone number in the audit log");
});

test("phone: only fictional 555-01xx numbers while the code is shown on screen", async () => {
  const b = browser();
  await join_(b, "Victim");
  assert.equal((await b("/api/auth/phone/start", { phone: "+1 212 555 1234" })).status, 400, "a real-looking number gets no code");
  assert.equal((await b("/api/auth/phone/start", { phone: "(917) 867-5309" })).status, 400);
  assert.equal((await b("/api/auth/phone/verify", { phone: "+1 212 555 1234", code: "123456" })).status, 400);
});

test("phone: wrong codes are counted, and the sixth try is refused", async () => {
  const b = browser();
  await join_(b, "Tomas");
  await b("/api/auth/phone/start", { phone: "6465550188" });
  for (let i = 0; i < 5; i++) assert.equal((await b("/api/auth/phone/verify", { phone: "6465550188", code: "000000" })).status, 400);
  assert.equal((await b("/api/auth/phone/verify", { phone: "6465550188", code: "000000" })).status, 429);
});

test("email: save a login, sign in elsewhere, wrong password and duplicates refused", async () => {
  const b = browser();
  await join_(b, "Grace");
  assert.equal((await b("/api/auth/email/signup", { email: "grace@nyu.test", password: "ninechars" })).status, 400, "10 characters minimum");
  assert.equal((await b("/api/auth/email/signup", { email: "Grace@NYU.test", password: "long enough pw" })).status, 200);
  assert.equal((await browser()("/api/auth/email/signup", { email: "grace@nyu.test", password: "long enough pw" })).status, 409);

  const other = browser();
  assert.equal((await other("/api/auth/email/signin", { email: "grace@nyu.test", password: "nope nope nope" })).status, 401);
  assert.equal((await other("/api/auth/email/signin", { email: "nobody@nyu.test", password: "nope nope nope" })).status, 401);
  assert.equal((await other("/api/auth/email/signin", { email: "grace@nyu.test", password: "long enough pw" })).status, 200);
  assert.equal((await other("/api/me")).body.student.display_name, "Grace");

  assert.equal((await other("/api/auth/signout", {})).status, 200);
  assert.equal((await other("/api/me")).status, 401);
});

test("delete my data removes the login too", async () => {
  const b = browser();
  await join_(b, "Ines");
  await phoneSignIn(b, "3475550177");
  assert.equal((await b("/api/me", undefined, "DELETE")).status, 200);
  assert.equal((await phoneSignIn(browser(), "3475550177")).status, 404);
});

test("admin dashboard: 404 for students, numbers and demo data for an allow-listed email", async () => {
  const student = browser();
  await join_(student, "Noor");
  assert.equal((await student("/api/admin/overview")).status, 404);
  assert.equal((await browser()("/api/auth/email/signup", { email: "intruder@bilt.test", password: "long enough pw" })).status, 400, "no login without a student");

  // An admin email can never self-register, with or without a session.
  assert.equal((await browser()("/api/auth/email/signup", { email: "ops@bilt.test", password: "a strong password" })).status, 403);
  assert.equal((await student("/api/auth/email/signup", { email: "SECOND@bilt.test", password: "a strong password" })).status, 403);
  assert.equal((await student("/api/admin/overview")).status, 404);

  // The admin login comes from ADMIN_PASSWORD_HASH on the server.
  const ops = browser();
  assert.equal((await ops("/api/auth/email/signin", { email: "ops@bilt.test", password: "the admin password" })).status, 401, "no hash set: no admin");
  process.env.ADMIN_PASSWORD_HASH = await hashPassword("the admin password");
  assert.equal((await ops("/api/auth/email/signin", { email: "ops@bilt.test", password: "a wrong password" })).status, 401);
  const signedIn = await ops("/api/auth/email/signin", { email: "ops@bilt.test", password: "the admin password" });
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.body.admin, true);
  assert.equal((await browser()("/api/auth/email/signin", { email: "ops@bilt.test", password: "the admin password" })).status, 200, "the staff login was created and works again");
  // An admin signs in from a browser that already has a student session: the session becomes the staff session.
  const shared = browser();
  await join_(shared, "Borrowed laptop");
  const switched = await shared("/api/auth/email/signin", { email: "ops@bilt.test", password: "the admin password" });
  assert.equal(switched.body.admin, true);
  assert.equal((await shared("/api/me")).status, 401, "the student's session is replaced, not merged");
  assert.equal((await shared("/api/admin/overview")).status, 200);

  // A student login whose email is added to ADMIN_EMAILS later is still not an admin (F21).
  const early = browser();
  await join_(early, "Early bird");
  assert.equal((await early("/api/auth/email/signup", { email: "later@bilt.test", password: "a student password" })).status, 200);
  const saved = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = `${saved}, later@bilt.test`;
  assert.equal((await early("/api/admin/overview")).status, 404);
  assert.equal((await early("/api/auth/me")).body.account.admin, false);
  process.env.ADMIN_EMAILS = saved;

  // Changing ADMIN_PASSWORD_HASH on Netlify changes the admin password, even after the first sign-in.
  process.env.ADMIN_PASSWORD_HASH = await hashPassword("a rotated admin password");
  assert.equal((await browser()("/api/auth/email/signin", { email: "ops@bilt.test", password: "the admin password" })).status, 401);
  assert.equal((await browser()("/api/auth/email/signin", { email: "ops@bilt.test", password: "a rotated admin password" })).status, 200);
  const empty = await ops("/api/admin/overview");
  assert.equal(empty.status, 200);

  const demo = await ops("/api/admin/demo-data", {});
  assert.equal(demo.body.students, 10);
  assert.equal((await ops("/api/admin/demo-data", {})).body.students, 10, "loading twice replaces, not doubles");
  const o = (await ops("/api/admin/overview")).body;
  assert.equal(o.accounts.filter((a: any) => a.demo).length, 10);
  assert.ok(o.totals.questions >= 51 && o.totals.cost_microusd > 0);
  assert.ok(o.totals.paid_cents >= 20000);
  assert.ok(o.schoolSpend.some((r: any) => r.school === "New York University" && r.category === "Fitness classes"));
  assert.ok(o.bySchool.some((r: any) => r.school === "UCLA"));
  assert.ok(o.accounts.every((a: any) => !/\+1\d{10}|@/.test(a.login) || a.login.includes("•")), "logins are masked");
  assert.equal(JSON.stringify(o).includes("student_visa"), false, "no immigration status on the dashboard");
  assert.ok((await q("SELECT 1 FROM audit_log WHERE action = 'admin.view'")).length >= 2, "admin views are audited");

  // A demo student signs in with their fictional number.
  const maya = browser();
  assert.equal((await phoneSignIn(maya, "+1 212 555 0101")).status, 200);
  assert.equal((await maya("/api/me")).body.student.display_name, "Maya");
});
