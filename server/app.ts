// Bilt Campus API (Hono on Netlify Server). netlify/server/index.ts exports this app.
import { Hono, type Context } from "hono";
import { getContext } from "@netlify/server";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import partnersJson from "../data/partners.json" with { type: "json" };
import { WhopWebhookError } from "../whop/webhook.ts";
import { handleWhopWebhook } from "../whop/store.ts";
import { deleteMyData } from "./retention.ts";
import { inviteLinkFor, inviteSummary, redeemInvite } from "./invites.ts";
import { partnerArea, searchSchools } from "./schools.ts";
import { acceptHousingReferral, housingReferralPreview, isBiltMember, setBiltMember } from "./referrals.ts";
import { audit, one, q, tx } from "./db.ts";
import { encrypt, mask, decrypt } from "./crypto.ts";
import { decideSecuredCard, upgradePath, usd } from "./card-engine.ts";
import { availability, CAMPUSES, isLive, liveScope, onTimeRentPayments, READ_TOOLS, readTool, searchRestaurants, searchRestaurantsNear, type Campus, type ReadTool } from "./bilt.ts";
import { ageOn, SAMPLE_SETS, type SampleSetId } from "./samples.ts";
import Anthropic from "@anthropic-ai/sdk";
import { askConcierge, cleanHistory, CONCIERGE_MODEL, costMicroUsd, HELP_TOPICS, traceUnanswered, type HelpTopic } from "./concierge.ts";
import { DUMMY_HASH, hashCode, hashPassword, isAdminEmail, maskEmail, maskPhone, newCode, normalizeEmail, normalizePhone, sameHash, verifyPassword } from "./auth.ts";
import { adminOverview, loadDemoData } from "./admin.ts";
import { CheckoutError, createSession, PREPAID_DEAL, readSession } from "./checkout.ts";
import type { Span } from "./tracing.ts";

type Vars = { Variables: { studentId: string } };
export const app = new Hono<Vars>();

const STATUSES = ["us_citizen", "permanent_resident", "student_visa", "other"] as const;
const CONSENT_TYPES = ["privacy_notice", "rent_reporting", "deposit_pledge"] as const;
export const CONSENT_VERSION = "2026-12-12";
const SESSION_COOKIE = "bc_session";
const STAFF_PREFIX = "a:"; // bc_session value for a staff login with no student (sign-in section)

const sessionSecret = (() => {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  console.warn("SESSION_SECRET is not set; using a random one for this process (sessions reset on restart)");
  return randomBytes(32).toString("base64");
})();

export class ApiError extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 429 | 502;
  constructor(status: 400 | 401 | 403 | 404 | 409 | 429 | 502, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------- middleware ----------
app.use("*", secureHeaders());
app.use("/api/*", bodyLimit({ maxSize: 32 * 1024 }));
// Live Bilt data (the member's real account) only goes to this laptop or devices on the private Tailscale network,
// or to a request with the laptop-only token. Anyone else on shared Wi-Fi gets the scrubbed recording.
function clientIp(): string | undefined {
  try {
    return getContext().ip; // from the socket, set by Netlify; not a spoofable header
  } catch {
    return undefined; // outside Netlify (tests)
  }
}
const isPrivateNet = (ip = "") => {
  const v4 = ip.replace(/^::ffff:/, "");
  if (v4 === "127.0.0.1" || ip === "::1") return true;
  const [a, b] = v4.split(".").map(Number);
  return a === 100 && b !== undefined && b >= 64 && b <= 127; // Tailscale CGNAT range 100.64.0.0/10
};
app.use("/api/*", (c, next) => {
  const token = process.env.LIVE_ACCESS_TOKEN;
  const given = c.req.header("x-live-token") ?? "";
  const tokenOk = !!token && given.length === token.length && timingSafeEqual(Buffer.from(given), Buffer.from(token));
  return liveScope.run(tokenOk || isPrivateNet(clientIp()), next);
});
// Cross-origin reads only from our own front ends (the public site, its deploy previews, local dev). Any other page
// gets no CORS header, so a browser won't let it read member data from a laptop running the live server.
const ALLOWED_ORIGIN = /^(https:\/\/([a-z0-9-]+--)?bilt-campus\.netlify\.app|http:\/\/(localhost|127\.0\.0\.1):(8888|8081|19006))$/;
app.use("/api/bilt/*", cors({ origin: (o) => (ALLOWED_ORIGIN.test(o) ? o : null), allowMethods: ["GET"], maxAge: 600 }));
app.use("/api/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: err.message }, err.status);
  if (err instanceof HTTPException) return c.json({ error: err.status === 413 ? "That request is too large." : err.message }, err.status);
  console.error(err);
  return c.json({ error: "Something went wrong on our side." }, 500);
});

async function readJson<T>(c: Context): Promise<T> {
  try {
    return (await c.req.json()) as T;
  } catch {
    throw new ApiError(400, "Send a JSON body.");
  }
}

function isHttps(c: Context) {
  return new URL(c.req.url).protocol === "https:" || c.req.header("x-forwarded-proto") === "https";
}

async function currentStudent(c: Context): Promise<string | undefined> {
  const id = await getSignedCookie(c, sessionSecret, SESSION_COOKIE);
  if (!id || id.startsWith(STAFF_PREFIX)) return undefined; // a staff session has no student
  const row = await one<{ id: string }>("SELECT id FROM students WHERE id = $1", [id]);
  return row?.id;
}

/** Routes behind this need a student session. */
const requireStudent = async (c: Context<Vars>, next: () => Promise<void>) => {
  const id = await currentStudent(c);
  if (!id) throw new ApiError(401, "Start onboarding first.");
  c.set("studentId", id);
  await next();
};

// ---------- health ----------
app.get("/api/health", (c) => c.json({ ok: true, biltMode: isLive() ? "live" : "recorded" }));

// ---------- Bilt member data (read only) ----------
// Member data (points, credit score, rent, card) is only for a signed-in student, never for anonymous visitors.
app.use("/api/bilt/*", requireStudent);
const BILT_ROUTES: Record<string, ReadTool> = {
  loyalty: "get_loyalty_user",
  leases: "list_my_leases",
  payments: "get_payment_history_v3",
  "rent-credit": "get_rent_credit_balance",
  "credit-score": "get_user_credit_score",
  card: "get_bilt_card_account_summary",
  offers: "get_offers",
  referrals: "get_referral_summary",
};

app.get("/api/bilt/home", async (c) => {
  const [loyalty, payments, score, card] = await Promise.all([
    readTool("get_loyalty_user"),
    readTool("get_payment_history_v3"),
    readTool("get_user_credit_score"),
    readTool("get_bilt_card_account_summary"),
  ]);
  const months = onTimeRentPayments(payments.data);
  return c.json({
    source: [loyalty, payments, score, card].every((r) => r.source === "live") ? "live" : "recorded",
    points: loyalty.data.availablePoints,
    tier: loyalty.data.currentTierName,
    biltCashCents: loyalty.data.biltCashCents,
    onTimeRentMonths: months.length,
    lastRentMonth: months[0] ?? null,
    creditScore: score.data,
    card: card.data,
  });
});

app.get("/api/bilt/:resource", async (c) => {
  const tool = BILT_ROUTES[c.req.param("resource")];
  if (!tool || !(tool in READ_TOOLS)) throw new ApiError(404, "Unknown Bilt resource.");
  const res = await readTool(tool);
  return c.json(res);
});

// Restaurants near the student's current location. POST so the location isn't in a URL (and so not in request logs).
app.post("/api/restaurants/near", async (c) => {
  const b = await readJson<{ lat?: number; lon?: number; campus?: string }>(c);
  const ok = (v: unknown, max: number): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max;
  if (!ok(b.lat, 90) || !ok(b.lon, 180)) throw new ApiError(400, "lat and lon must be numbers.");
  const campus = (b.campus && b.campus in CAMPUSES ? b.campus : "nyu") as Campus;
  const r = await searchRestaurantsNear({ lat: b.lat, lon: b.lon }, campus);
  return c.json({ merchants: r.data.merchants, source: r.source, near: r.near });
});

app.get("/api/restaurants", async (c) => {
  const campus = c.req.query("campus") as Campus;
  if (!(campus in CAMPUSES)) throw new ApiError(400, "campus must be nyu or rutgers-nb.");
  return c.json(await searchRestaurants(campus));
});

app.get("/api/restaurants/:id/availability", async (c) => {
  const id = c.req.param("id");
  const date = c.req.query("date") ?? new Date().toISOString().slice(0, 10);
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "Bad restaurant id or date.");
  const party = Math.min(8, Math.max(1, Number(c.req.query("party") ?? 2) || 2));
  return c.json(await availability(id, date, party));
});

// ---------- deals ----------
type Partner = (typeof partnersJson)[number];

app.get("/api/deals", async (c) => {
  const campus = (c.req.query("campus") ?? "nyu") as Campus;
  if (!(campus in CAMPUSES)) throw new ApiError(400, "campus must be nyu or rutgers-nb.");
  const state = await q<{ partner_id: string; active: boolean }>("SELECT partner_id, active FROM partner_deal_state");
  const active = new Map(state.map((s) => [s.partner_id, s.active]));
  const partners = (partnersJson as Partner[])
    .map((p) => ({ ...p, active: active.get(p.id) ?? p.active }))
    .filter((p) => p.active && p.campus === campus);
  const [offers, restaurants] = await Promise.all([readTool("get_offers"), searchRestaurants(campus)]);
  return c.json({
    partners,
    restaurants: restaurants.data.merchants,
    offers: offers.data.cardholder.offers,
    rentDay: offers.data.rent_day.offers,
    source: offers.source,
  });
});

// Whop "Campus Partner" plan: a paid membership switches that partner's deal on or off. Praveer's handler
// verifies the signature on the raw body; we only store the result.
app.post("/api/whop/webhook", async (c) => {
  const raw = await c.req.text();
  try {
    await handleWhopWebhook(raw, Object.fromEntries(c.req.raw.headers)); // verifies, then saves state + audit (Praveer)
    return c.body(null, 200);
  } catch (err) {
    if (err instanceof WhopWebhookError) return c.text(err.message, 401);
    throw err;
  }
});

// ---------- onboarding ----------
// School search for onboarding (server/schools.ts): any U.S. college or university, with coordinates.
const schoolSearches = new Map<string, number[]>();
app.get("/api/schools", async (c) => {
  const ip = clientIp();
  if (ip) {
    const now = Date.now();
    const recent = (schoolSearches.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 60) throw new ApiError(429, "Too many searches. Try again in a minute.");
    schoolSearches.set(ip, [...recent, now]);
  }
  try {
    return c.json({ schools: await searchSchools(c.req.query("q") ?? "") });
  } catch {
    throw new ApiError(502, "School search is unavailable right now. Try again in a minute.");
  }
});

const startsByIp = new Map<string, number[]>();
const STARTS_PER_HOUR = 150; // one venue Wi-Fi shares one address
app.post("/api/onboarding/start", async (c) => {
  // ponytail: in-memory per instance; a shared store if this ever runs on many instances.
  const ip = clientIp();
  if (ip) {
    const now = Date.now();
    const recent = (startsByIp.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= STARTS_PER_HOUR) throw new ApiError(429, "Too many sign-ups from this network. Try again later.");
    startsByIp.set(ip, [...recent, now]);
  }
  const body = await readJson<{
    displayName?: string;
    campus?: string;
    school?: { name?: unknown; lat?: unknown; lon?: unknown };
    student?: boolean;
    biltMember?: boolean;
    acceptPrivacyNotice?: boolean;
    ref?: string;
  }>(c);
  const name = (body.displayName ?? "").trim();
  if (!name || name.length > 40) throw new ApiError(400, "Tell us your first name (up to 40 characters).");
  // A student picks any school from the search (issue #17, migration 0005). `campus` is only the sample-partner area,
  // derived from the school's coordinates; the older two-campus field still works (the trigger fills the school).
  const isStudent = body.student !== false;
  let school: { name: string; lat: number; lon: number } | null = null;
  let campus: Campus | null = null;
  if (isStudent && body.school) {
    const { name: schoolName, lat, lon } = body.school;
    const ok = typeof schoolName === "string" && schoolName.trim().length >= 1 && schoolName.trim().length <= 120;
    if (!ok || typeof lat !== "number" || typeof lon !== "number" || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      throw new ApiError(400, "Pick your school from the list.");
    school = { name: schoolName.trim(), lat, lon };
    campus = partnerArea({ lat, lon });
  } else if (isStudent) {
    if (!body.campus || !(body.campus in CAMPUSES)) throw new ApiError(400, "Pick your school.");
    campus = body.campus as Campus;
  }
  if (body.acceptPrivacyNotice !== true) throw new ApiError(400, "Please read and accept the privacy notice.");

  const row = await one<{ id: string }>(
    "INSERT INTO students (display_name, campus, is_student, bilt_member, school_name, school_lat, school_lon) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    [name, campus, isStudent, body.biltMember === true, school?.name ?? null, school?.lat ?? null, school?.lon ?? null],
  );
  const id = row!.id;
  await q("INSERT INTO consents (student_id, type, version) VALUES ($1, 'privacy_notice', $2)", [id, CONSENT_VERSION]);
  await audit(id, "student", "onboarding.start", { campus, isStudent });
  // Signed up through a classmate's invite link (server/invites.ts). A bad code never blocks onboarding.
  const invite = body.ref ? await redeemInvite(id, body.ref) : null;
  await setSignedCookie(c, SESSION_COOKIE, id, sessionSecret, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return c.json({ id, invite });
});

app.use("/api/onboarding/status", requireStudent);
app.post("/api/onboarding/status", async (c) => {
  const { status } = await readJson<{ status?: string }>(c);
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) throw new ApiError(400, "Pick one of the options.");
  await q("UPDATE students SET status = $2 WHERE id = $1", [c.var.studentId, status]);
  await audit(c.var.studentId, "student", "onboarding.status");
  return c.json({ ok: true, documents: status === "student_visa" ? ["passport", "i20"] : ["government_id"] });
});

app.get("/api/onboarding/sample-documents", (c) =>
  c.json(
    Object.entries(SAMPLE_SETS).map(([id, s]) => ({
      id,
      title: s.title,
      forStatus: s.forStatus,
      documents: s.documents.map((d) => ({ ...d, documentNumber: mask(d.documentNumber) })),
    })),
  ),
);

app.use("/api/onboarding/documents", requireStudent);
app.post("/api/onboarding/documents", async (c) => {
  const { sampleSet } = await readJson<{ sampleSet?: string }>(c);
  const set = SAMPLE_SETS[sampleSet as SampleSetId];
  if (!set) throw new ApiError(400, "Pick one of the sample documents.");
  const student = await one<{ status: string | null }>("SELECT status FROM students WHERE id = $1", [c.var.studentId]);
  if (!student?.status) throw new ApiError(409, "Answer the status question first.");
  if (student.status === "student_visa" && set.forStatus !== "student_visa")
    throw new ApiError(400, "On a student visa, use your passport and I-20.");
  if (student.status !== "student_visa" && set.forStatus === "student_visa")
    throw new ApiError(400, "Use a U.S. government ID.");

  const today = new Date().toISOString().slice(0, 10);
  const checks = set.documents.map((d) => ({ doc: d, ok: d.expiresOn > today }));
  const verified = checks.every((x) => x.ok);
  const retainUntil = new Date();
  retainUntil.setUTCFullYear(retainUntil.getUTCFullYear() + 5);

  for (const { doc, ok } of checks) {
    await q(
      `INSERT INTO identity_checks (student_id, doc_type, issuing_country_enc, document_number_enc, expires_on, method, result, retain_until)
       VALUES ($1, $2, $3, $4, $5, 'sample_document_demo', $6, $7)`,
      [c.var.studentId, doc.docType, encrypt(doc.issuingCountry), encrypt(doc.documentNumber), doc.expiresOn, ok ? "verified" : "failed", retainUntil.toISOString().slice(0, 10)],
    );
  }
  // Only what the product needs from the document: under 21 or not, and when to re-check status.
  const dob = set.documents[0].dateOfBirth;
  const i20 = set.documents.find((d) => d.docType === "i20");
  await q("UPDATE students SET is_under_21 = $2, status_recheck_on = $3 WHERE id = $1", [
    c.var.studentId,
    ageOn(dob) < 21,
    i20 && "programEndDate" in i20 ? i20.programEndDate : null,
  ]);
  await audit(c.var.studentId, "system", "identity.check", { result: verified ? "verified" : "failed", docs: set.documents.length });
  return c.json({ verified, documents: set.documents.map((d) => ({ docType: d.docType, label: d.label, number: mask(d.documentNumber) })) });
});

app.use("/api/consents", requireStudent);
app.post("/api/consents", async (c) => {
  const { type, accepted } = await readJson<{ type?: string; accepted?: boolean }>(c);
  if (!CONSENT_TYPES.includes(type as (typeof CONSENT_TYPES)[number])) throw new ApiError(400, "Unknown consent.");
  if (accepted === false) {
    await q("UPDATE consents SET withdrawn_at = now() WHERE student_id = $1 AND type = $2 AND withdrawn_at IS NULL", [c.var.studentId, type]);
  } else {
    await q(
      `INSERT INTO consents (student_id, type, version) VALUES ($1, $2, $3)
       ON CONFLICT (student_id, type, version) DO UPDATE SET withdrawn_at = NULL, accepted_at = now()`,
      [c.var.studentId, type, CONSENT_VERSION],
    );
  }
  await audit(c.var.studentId, "student", accepted === false ? "consent.withdraw" : "consent.accept", { type });
  return c.json({ ok: true });
});

// ---------- secured card ----------
async function activeConsent(studentId: string, type: string) {
  return !!(await one("SELECT 1 FROM consents WHERE student_id = $1 AND type = $2 AND withdrawn_at IS NULL", [studentId, type]));
}

app.use("/api/card/*", requireStudent);
app.post("/api/card/apply", async (c) => {
  const body = await readJson<{ depositCents?: number; hasIndependentIncome?: boolean; hasCosigner21?: boolean }>(c);
  const id = c.var.studentId;
  const s = await one<{ is_under_21: boolean | null }>("SELECT is_under_21 FROM students WHERE id = $1", [id]);
  const verified = !!(await one("SELECT 1 FROM identity_checks WHERE student_id = $1 AND result = 'verified'", [id]));
  const payments = await readTool("get_payment_history_v3");
  const decision = decideSecuredCard({
    depositCents: Number(body.depositCents),
    isUnder21: s?.is_under_21 ?? true,
    hasIndependentIncome: body.hasIndependentIncome === true,
    hasCosigner21: body.hasCosigner21 === true,
    identityVerified: verified,
    pledgeAccepted: await activeConsent(id, "deposit_pledge"),
    onTimeRentPayments: onTimeRentPayments(payments.data).length,
  });
  await tx(async (tq) => {
    // Applications from one student run one at a time, so closing the old card and opening the new one can't interleave.
    await tq("SELECT pg_advisory_xact_lock(hashtext($1))", [id]);
    // One statement: an approval closes the previous approved card and opens the new one together.
    await tq(
      `WITH closed AS (
         UPDATE secured_cards SET status = 'closed', closed_at = now()
         WHERE student_id = $1 AND status = 'approved' AND $4 = 'approved' RETURNING id
       )
       INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons)
       SELECT $1, $2, $3, $4, $5::jsonb FROM (SELECT count(*) FROM closed) AS done`,
      [
      id,
    Number.isInteger(decision.depositCents) && decision.depositCents >= 0 && decision.depositCents <= 100_000_000 ? decision.depositCents : 0,
      decision.limitCents,
      decision.status,
      JSON.stringify({ reasons: decision.reasons, nextStep: decision.nextStep }),
      ],
    );
  });
  await audit(id, "system", "card.decision", { status: decision.status, limitCents: decision.limitCents });
  return c.json(decision);
});

app.get("/api/card/status", async (c) => {
  const card = await one<{ deposit_cents: number; limit_cents: number; status: string; reasons: { reasons: string[]; nextStep: string }; created_at: string }>(
    "SELECT deposit_cents, limit_cents, status, reasons, created_at FROM secured_cards WHERE student_id = $1 AND status = 'approved' ORDER BY created_at DESC LIMIT 1",
    [c.var.studentId],
  );
  const payments = await readTool("get_payment_history_v3");
  const rentMonths = onTimeRentPayments(payments.data).length;
  return c.json({
    card: card && { ...card, depositLabel: usd(card.deposit_cents), limitLabel: usd(card.limit_cents) },
    ladder: upgradePath(0, rentMonths),
  });
});

// ---------- me ----------
app.use("/api/me", requireStudent);
app.get("/api/me", async (c) => {
  const id = c.var.studentId;
  const student = await one(
    "SELECT display_name, campus, school_name, school_lat, school_lon, is_student, status, is_under_21, status_recheck_on, bilt_member, created_at FROM students WHERE id = $1",
    [id],
  );
  const checks = await q<{ doc_type: string; document_number_enc: string; result: string; verified_at: string; expires_on: string }>(
    "SELECT doc_type, document_number_enc, result, verified_at, expires_on FROM identity_checks WHERE student_id = $1 ORDER BY verified_at",
    [id],
  );
  const consents = await q("SELECT type, version, accepted_at FROM consents WHERE student_id = $1 AND withdrawn_at IS NULL", [id]);
  const card = await one(
    "SELECT deposit_cents, limit_cents, status, reasons FROM secured_cards WHERE student_id = $1 ORDER BY (status = 'approved') DESC, created_at DESC LIMIT 1",
    [id],
  );
  return c.json({
    student,
    identityChecks: checks.map((k) => ({
      docType: k.doc_type,
      number: mask(decrypt(k.document_number_enc)),
      result: k.result,
      verifiedAt: k.verified_at,
      expiresOn: k.expires_on,
    })),
    consents,
    card: card ?? null,
  });
});

// Delete my data: one atomic Postgres call (server/retention.ts, Praveer). Records the law requires keeping (CIP
// record if a card was opened, card decisions, the deposit pledge) are detached and kept until retain_until.
app.delete("/api/me", async (c) => {
  const id = await currentStudent(c);
  if (!id) throw new ApiError(401, "No session.");
  const result = await deleteMyData(id);
  if (!result) throw new ApiError(404, "No such student.");
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json(result);
});

// ---------- Rental Passport ----------
// Objective facts only. On-time rent months come from Bilt's rent history; the lease and move-out items are
// demo samples until a property manager can report them. The student sees, shares and disputes every item.
const PASSPORT_COLUMNS = "id, kind, source, period, passed, disputed_at, dispute_note";
const token = () => randomBytes(18).toString("base64url");

app.use("/api/passport", requireStudent);
app.use("/api/passport/items/*", requireStudent);
app.use("/api/passport/shares", requireStudent);
app.use("/api/passport/shares/*", requireStudent);

app.get("/api/passport", async (c) => {
  const id = c.var.studentId;
  const payments = await readTool("get_payment_history_v3");
  const months = onTimeRentPayments(payments.data);
  if (months.length) {
    await q(
      `INSERT INTO rental_passport_items (student_id, kind, source, period, passed)
       SELECT $1, 'on_time_rent', 'demo_bilt_account', m, true FROM unnest($2::text[]) AS m
       ON CONFLICT (student_id, kind, period) DO NOTHING`,
      [id, months],
    );
  }
  const items = await q(`SELECT ${PASSPORT_COLUMNS} FROM rental_passport_items WHERE student_id = $1 ORDER BY kind = 'on_time_rent' DESC, kind, period DESC`, [id]);
  const shares = await q(
    "SELECT id, recipient, token, created_at, expires_at FROM passport_shares WHERE student_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC",
    [id],
  );
  return c.json({ items, shares, source: payments.source });
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
app.post("/api/passport/items/:itemId/dispute", async (c) => {
  if (!UUID.test(c.req.param("itemId"))) throw new ApiError(404, "Item not found.");
  const { note } = await readJson<{ note?: string }>(c);
  const text = (note ?? "").trim();
  if (!text || text.length > 500) throw new ApiError(400, "Tell us what's wrong (up to 500 characters).");
  const row = await one(
    "UPDATE rental_passport_items SET disputed_at = now(), dispute_note = $3 WHERE id = $1 AND student_id = $2 RETURNING id",
    [c.req.param("itemId"), c.var.studentId, text],
  );
  if (!row) throw new ApiError(404, "Item not found.");
  await audit(c.var.studentId, "student", "passport.dispute", { itemId: c.req.param("itemId") });
  return c.json({ ok: true });
});

app.post("/api/passport/shares", async (c) => {
  const { recipient } = await readJson<{ recipient?: string }>(c);
  const label = (recipient ?? "").trim();
  if (!label || label.length > 80) throw new ApiError(400, "Who is this for? (up to 80 characters)");
  const share = await one(
    "INSERT INTO passport_shares (student_id, token, recipient, expires_at) VALUES ($1, $2, $3, now() + interval '14 days') RETURNING id, token, recipient, expires_at",
    [c.var.studentId, token(), label],
  );
  await audit(c.var.studentId, "student", "passport.share", { shareId: (share as { id: string }).id });
  return c.json(share);
});

app.delete("/api/passport/shares/:shareId", async (c) => {
  if (!UUID.test(c.req.param("shareId"))) throw new ApiError(404, "Share not found.");
  const row = await one("UPDATE passport_shares SET revoked_at = now() WHERE id = $1 AND student_id = $2 RETURNING id", [
    c.req.param("shareId"),
    c.var.studentId,
  ]);
  if (!row) throw new ApiError(404, "Share not found.");
  await audit(c.var.studentId, "student", "passport.revoke", { shareId: c.req.param("shareId") });
  return c.json({ ok: true });
});

// What a property manager sees from a share link: first name and the objective items. Never status, visa or country.
app.get("/api/passport/shared/:token", async (c) => {
  const share = await one<{ student_id: string; recipient: string; expires_at: string }>(
    "SELECT student_id, recipient, expires_at FROM passport_shares WHERE token = $1 AND revoked_at IS NULL AND expires_at > now()",
    [c.req.param("token")],
  );
  if (!share) throw new ApiError(404, "This link expired or was revoked.");
  const s = await one<{ display_name: string }>("SELECT display_name FROM students WHERE id = $1", [share.student_id]);
  const items = await q<{ kind: string; period: string; passed: boolean; disputed_at: string | null }>(
    "SELECT kind, period, passed, disputed_at FROM rental_passport_items WHERE student_id = $1 ORDER BY kind = 'on_time_rent' DESC, kind, period DESC",
    [share.student_id],
  );
  await audit(share.student_id, "system", "passport.viewed", {});
  return c.json({ firstName: s?.display_name, recipient: share.recipient, expiresAt: share.expires_at, items: items.map((i) => ({ ...i, disputed: !!i.disputed_at, disputed_at: undefined })) });
});

// ---------- Bilt Checkout: one prepaid student deal ----------
app.get("/api/checkout/deal", (c) => c.json(PREPAID_DEAL));

const checkoutsByIp = new Map<string, number[]>();
app.post("/api/checkout", async (c) => {
  const studentId = await currentStudent(c);
  const ip = clientIp();
  if (!studentId && ip) {
    const now = Date.now();
    const recent = (checkoutsByIp.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= 20) throw new ApiError(429, "Too many checkouts from this network. Try again later.");
    checkoutsByIp.set(ip, [...recent, now]);
  }
  // Guest mode: Bilt gets a stable pseudonymous id, never a name or email.
  const customerId = `bc_${createHash("sha256").update(studentId ?? randomBytes(16).toString("hex")).digest("hex").slice(0, 24)}`;
  const order = await one<{ id: string }>(
    "INSERT INTO orders (student_id, deal_id, amount_cents, status) VALUES ($1, $2, $3, 'created') RETURNING id",
    [studentId ?? null, PREPAID_DEAL.id, PREPAID_DEAL.priceCents],
  );
  const origin = new URL(c.req.url).origin;
  const returnBase = isHttps(c) ? origin.replace(/^http:/, "https:") : "http://localhost:8888";
  try {
    const s = await createSession(order!.id, customerId, returnBase);
    await q("UPDATE orders SET checkout_reference = $2, updated_at = now() WHERE id = $1", [order!.id, s.sessionId]);
    await audit(studentId ?? null, "checkout", "checkout.session", { orderId: order!.id });
    return c.json({ orderId: order!.id, checkoutUrl: s.checkoutUrl, expiresAt: s.expiresAt });
  } catch (e) {
    await q("UPDATE orders SET status = 'failed', updated_at = now() WHERE id = $1", [order!.id]);
    if (e instanceof CheckoutError) throw new ApiError(502, e.message);
    throw e;
  }
});

// A redirect is not proof of payment: confirm by reading the session from Bilt.
app.get("/api/checkout/:orderId", async (c) => {
  const order = await one<{ id: string; checkout_reference: string | null; status: string; student_id: string | null }>(
    "SELECT id, checkout_reference, status, student_id FROM orders WHERE id = $1",
    [c.req.param("orderId")],
  ).catch(() => undefined);
  if (!order?.checkout_reference) throw new ApiError(404, "Order not found.");
  if (order.student_id && order.student_id !== (await currentStudent(c))) throw new ApiError(404, "Order not found.");
  if (order.status === "paid") return c.json({ status: "paid" });
  try {
    const s = await readSession(order.checkout_reference);
    const status = s.status === "COMPLETED" ? "paid" : ["CANCELLED", "EXPIRED"].includes(s.status) ? "cancelled" : "created";
    if (status !== order.status) {
      await q("UPDATE orders SET status = $2, updated_at = now() WHERE id = $1", [order.id, status]);
      await audit(null, "checkout", "checkout.status", { orderId: order.id, status });
    }
    return c.json({ status, biltStatus: s.status });
  } catch (e) {
    if (e instanceof CheckoutError) throw new ApiError(502, e.message);
    throw e;
  }
});

// ---------- concierge ----------
// ponytail: in-memory limiter per instance (Netlify runs up to 3); a shared store if abuse shows up.
const asked = new Map<string, number[]>();
const LIMIT_PER_HOUR = 20;
// Every question costs model credit, and anyone can start a session, so each instance also caps the total.
const TOTAL_PER_HOUR = 120;
let askedTotal: number[] = [];

app.post("/api/concierge", async (c) => {
  const body = await readJson<{ question?: string; history?: unknown; origin?: string }>(c);
  const text = (body.question ?? "").trim();
  if (!text || text.length > 500) throw new ApiError(400, "Ask a question (up to 500 characters).");
  const history = cleanHistory(body.history);
  // Links are built on the app's own address, like the share links in the app.
  const origin = /^https?:\/\/[\w.-]+(:\d+)?$/.test(body.origin ?? "") ? body.origin! : (process.env.URL ?? "https://bilt-campus.netlify.app");

  const studentId = await currentStudent(c);
  const who = studentId ?? clientIp() ?? "anon"; // socket IP from Netlify, not a header the client sets
  const sessionHash = createHmac("sha256", sessionSecret).update(who).digest("hex").slice(0, 16); // keyed, so an IP can't be guessed back
  // Every question gets one Langfuse trace: askConcierge sends it once the model is asked, and anything that stops the
  // question before that (switched off, over a limit, a failed read) sends its own here.
  const started = Date.now();
  const spans: Span[] = [];
  let modelAsked = false;
  try {
    if (!process.env.ANTHROPIC_API_KEY) throw new ApiError(502, "The concierge isn't switched on yet.");
    const now = Date.now();
    askedTotal = askedTotal.filter((t) => now - t < 3_600_000);
    if (askedTotal.length >= TOTAL_PER_HOUR) throw new ApiError(429, "The concierge is busy right now. Try again in a few minutes.");
    const recent = (asked.get(who) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= LIMIT_PER_HOUR) throw new ApiError(429, "That's a lot of questions. Try again in a bit.");
    asked.set(who, [...recent, now]);
    askedTotal.push(now);

    // Each Bilt read becomes a span in the trace, with its latency and whether it was live or recorded.
    const timed = async <T extends { source: string; ms: number }>(name: string, p: Promise<T>) => {
      const start = Date.now();
      const r = await p;
      spans.push({ name: `bilt.${name}`, start, end: Date.now(), attributes: { "langfuse.observation.type": "tool", source: r.source, ms: r.ms } });
      return r;
    };
    const none = Promise.resolve(undefined);
    const studentRow = studentId
      ? one<{ campus: Campus | null; bilt_member: boolean; school_name: string | null; school_lat: number | null; school_lon: number | null }>(
          "SELECT campus, bilt_member, school_name, school_lat, school_lon FROM students WHERE id = $1",
          [studentId],
        )
      : none;
    // Restaurants on Bilt near the student's school. A sample-partner area (NYU, Rutgers) uses its campus search; any
    // other school searches at its coordinates, and the recording (which only has the two campuses) gives nothing.
    // A visitor without a session sees the NYU demo.
    const nearSchool = async (st: Awaited<typeof studentRow>, query?: string) => {
      const area = studentId ? (st?.campus ?? null) : "nyu";
      if (area) return searchRestaurants(area, query);
      if (st?.school_lat == null || st.school_lon == null) return { source: "recorded", ms: 0, data: { merchants: [] } };
      const r = await searchRestaurantsNear({ lat: st.school_lat, lon: st.school_lon }, "nyu", query);
      return r.near === "you" ? r : { ...r, data: { merchants: [] } };
    };
    // The database and Bilt reads run together; only the restaurant search waits for the student's school.
    const [student, card, reporting, invites, housing, state, payments, offers, loyalty, score, restaurants] = await Promise.all([
      studentRow,
      studentId
        ? one<{ status: string; limit_cents: number; reasons: { reasons: string[]; nextStep: string } }>(
            "SELECT status, limit_cents, reasons FROM secured_cards WHERE student_id = $1 ORDER BY created_at DESC LIMIT 1",
            [studentId],
          )
        : none,
      studentId ? one("SELECT 1 FROM consents WHERE student_id = $1 AND type = 'rent_reporting' AND withdrawn_at IS NULL", [studentId]) : none,
      studentId ? inviteSummary(studentId) : none,
      studentId
        ? q<{ property: string; accepted: boolean }>(
            "SELECT property, accepted_at IS NOT NULL AS accepted FROM referrals WHERE student_id = $1 ORDER BY created_at DESC LIMIT 5",
            [studentId],
          )
        : Promise.resolve([]),
      q<{ partner_id: string; active: boolean }>("SELECT partner_id, active FROM partner_deal_state"),
      timed("get_payment_history_v3", readTool("get_payment_history_v3")),
      timed("get_offers", readTool("get_offers")),
      timed("get_loyalty_user", readTool("get_loyalty_user")),
      timed("get_user_credit_score", readTool("get_user_credit_score")),
      studentRow.then((st) => timed("omnisearch", nearSchool(st))),
    ]);
    const campus: Campus | null = studentId ? (student?.campus ?? null) : "nyu"; // sample-partner area, if any
    const off = new Set(state.filter((s) => !s.active).map((s) => s.partner_id));

    modelAsked = true;
    const { answer, cards, inputTokens, outputTokens, toolCalls } = await askConcierge(
      {
        signedIn: !!studentId,
        campus: student?.school_name ?? (campus ? CAMPUSES[campus].label : "not set"),
        campusArea: campus === "nyu" ? "Washington Square, Greenwich Village, Manhattan" : campus === "rutgers-nb" ? "College Ave, New Brunswick, New Jersey" : undefined,
        partnerArea: campus ?? undefined,
        today: new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" }),
        cardStatus: card ? `${card.status}${card.status === "approved" ? `, limit ${usd(card.limit_cents)}` : ""}` : undefined,
        cardReasons: card?.reasons.reasons ?? [],
        cardNextStep: card?.reasons.nextStep,
        // Account facts only for a signed-in student; a visitor without a session gets none.
        onTimeRentMonths: studentId ? onTimeRentPayments(payments.data).length : undefined,
        rentReporting: studentId ? !!reporting : undefined,
        points: studentId ? loyalty.data.availablePoints : undefined,
        tier: studentId ? loyalty.data.currentTierName : undefined,
        biltCashCents: studentId ? loyalty.data.biltCashCents : undefined,
        creditScore: studentId ? { score: score.data.credit_score, rating: score.data.score_rating } : undefined,
        rentDay: {
          date: offers.data.rent_day.offers.rent_day_date_display,
          offers: offers.data.rent_day.offers.offers.map((o) => `${o.benefit_title} (${o.featured_inline_description ?? o.benefit_description})`),
        },
        biltMember: student?.bilt_member,
        invitesJoined: invites?.joined,
        housingReferrals: housing,
        partnerDeals: (partnersJson as Partner[]).filter((p) => campus && p.campus === campus && p.active && !off.has(p.id)).map((p) => `${p.name}: ${p.deal.summary} (${p.deal.terms})`),
        restaurants: restaurants.data.merchants.slice(0, 6).map((m) => `${m.name} (${m.description ?? "restaurant"}, id ${m.merchant_catalog_id})`),
        perks: offers.data.cardholder.offers.map((o) => `${o.benefit_title}: ${o.benefit_description}${o.default_link ? ` More: ${o.default_link}` : ""}`),
      },
      text,
      sessionHash,
      {
        signedIn: !!studentId,
        biltMember: student?.bilt_member,
        origin,
        // Tools read through the app's own routes as this student, so they get the same session, checks and live/recorded rule.
        api: async (path) => {
          const res = await app.request(path, { headers: { cookie: c.req.header("cookie") ?? "", "x-live-token": c.req.header("x-live-token") ?? "" } });
          const body = (await res.json()) as { error?: string };
          if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
          return body;
        },
        findRestaurants: async (query) =>
          (await nearSchool(student, query)).data.merchants.map((m) => ({
            id: m.merchant_catalog_id,
            name: m.name,
            description: m.description,
            neighborhood: m.address?.neighborhood,
            distanceMiles: m.distance_miles,
            offer: m.offers?.[0]?.text,
          })),
      },
      spans,
      history,
    );
    // Token spend for the admin dashboard: counts only, never the question or the answer.
    await q(
      "INSERT INTO concierge_usage (student_id, school_name, model, input_tokens, output_tokens, cost_microusd, tool_calls) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [studentId ?? null, student?.school_name ?? null, CONCIERGE_MODEL, inputTokens, outputTokens, costMicroUsd(inputTokens, outputTokens), toolCalls],
    ).catch((e: unknown) => console.warn(`concierge usage not recorded: ${(e as Error).message}`));
    return c.json({ answer, cards });
  } catch (e) {
    if (!modelAsked) traceUnanswered(text, sessionHash, started, spans, e instanceof ApiError ? e.message : "error before the model call");
    if (e instanceof Anthropic.RateLimitError) throw new ApiError(429, "The concierge is busy right now. Try again in a minute.");
    if (e instanceof Anthropic.APIError) {
      console.warn(`concierge model call failed: HTTP ${e.status}`);
      throw new ApiError(502, "The concierge is unavailable right now. Try again in a minute.");
    }
    throw e;
  }
});

// A student who needs a person picks chat, a callback in 5-10 minutes, or a call at a set time. In production this
// opens a case in Bilt Member Services' queue with the concierge's summary; here it records the request (no free
// text, no phone number: the call goes to the phone on the Bilt account) and returns a case reference.
const HANDOFF_CHANNELS = ["chat", "callback", "scheduled"] as const;
app.use("/api/concierge/handoff", requireStudent);
app.post("/api/concierge/handoff", async (c) => {
  const b = await readJson<{ channel?: string; topic?: string; at?: string }>(c);
  const channel = HANDOFF_CHANNELS.find((ch) => ch === b.channel);
  if (!channel) throw new ApiError(400, "Pick chat, a callback or a scheduled call.");
  const topic: HelpTopic = HELP_TOPICS.find((t) => t === b.topic) ?? "other";
  let at: string | undefined;
  if (channel === "scheduled") {
    const t = Date.parse(b.at ?? "");
    if (!(t > Date.now() && t < Date.now() + 14 * 86_400_000)) throw new ApiError(400, "Pick a time in the next two weeks.");
    at = new Date(t).toISOString();
  }
  const ref = `C-${randomBytes(3).toString("hex").toUpperCase()}`;
  await audit(c.var.studentId, "student", "concierge.handoff", { channel, topic, at, ref });
  return c.json({ ref, channel, at });
});

// ---------- sign-in (F13 in issue #19) ----------
// Phone number and a one-time code, the way Bilt signs members in, or email and a password. A login belongs to one
// student; signing up attaches it to the student this browser already has, so nothing done before is lost. Staff
// (ADMIN_EMAILS) can have an email login with no student. Sign-in sets a fresh session cookie for that student.
// One cookie only: Netlify's function runtime keeps just one Set-Cookie per response. bc_session holds the student
// id, or "a:<account id>" for a staff login with no student; the login is found from either.
const authHits = new Map<string, number[]>();
function authLimit(key: string, max: number) {
  const now = Date.now();
  const recent = (authHits.get(key) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= max) throw new ApiError(429, "Too many tries. Wait a bit and try again.");
  authHits.set(key, [...recent, now]);
}
type Account = { id: string; student_id: string | null; phone: string | null; email: string | null };
async function currentAccount(c: Context): Promise<Account | undefined> {
  const id = await getSignedCookie(c, sessionSecret, SESSION_COOKIE);
  if (!id) return undefined;
  return id.startsWith(STAFF_PREFIX)
    ? one<Account>("SELECT id, student_id, phone, email FROM accounts WHERE id = $1 AND student_id IS NULL", [id.slice(STAFF_PREFIX.length)])
    : one<Account>("SELECT id, student_id, phone, email FROM accounts WHERE student_id = $1", [id]);
}
async function signIn(c: Context, account: Account, method: "phone" | "email") {
  const opts = { httpOnly: true, secure: isHttps(c), sameSite: "Lax" as const, path: "/", maxAge: 60 * 60 * 24 * 30 };
  await setSignedCookie(c, SESSION_COOKIE, account.student_id ?? `${STAFF_PREFIX}${account.id}`, sessionSecret, opts);
  await q("UPDATE accounts SET last_sign_in_at = now() WHERE id = $1", [account.id]);
  await audit(account.student_id, "student", "auth.sign_in", { method });
  return c.json({ signedIn: true, student: !!account.student_id, admin: !account.student_id && isAdminEmail(account.email) });
}

app.get("/api/auth/me", async (c) => {
  const a = await currentAccount(c);
  const student = await currentStudent(c);
  return c.json({
    student: !!student,
    account: a && {
      login: a.phone ? `Phone ${maskPhone(a.phone)}` : `Email ${maskEmail(a.email!)}`,
      phone: !!a.phone,
      email: !!a.email,
      admin: !a.student_id && isAdminEmail(a.email),
    },
  });
});

// Step 1: a six-digit code for the phone. Prototype: no SMS is sent and the code comes back so the demo can show it,
// so a code proves nothing about who holds the number. Phone sign-in therefore takes only the fictional 555-0100 to
// 555-0199 demo numbers: a real number can never be saved, so no real student's login can be taken this way.
// Email and password is the real way in until an SMS provider sends the code instead.
const DEMO_PHONE = /^\+1[2-9]\d{2}55501\d{2}$/;
const demoPhone = (raw: unknown) => {
  const phone = normalizePhone(raw);
  if (!phone) throw new ApiError(400, "Enter a U.S. mobile number.");
  if (!DEMO_PHONE.test(phone)) throw new ApiError(400, "Phone sign-in takes numbers from 555-0100 to 555-0199 for now. Sign in with email instead.");
  return phone;
};
app.post("/api/auth/phone/start", async (c) => {
  const { phone: raw } = await readJson<{ phone?: string }>(c);
  const phone = demoPhone(raw);
  authLimit(`code-ip:${clientIp() ?? "anon"}`, 20);
  authLimit(`code-phone:${phone}`, 5);
  const code = newCode();
  await q(
    `INSERT INTO otp_codes (phone, code_hash, expires_at, attempts) VALUES ($1, $2, now() + interval '10 minutes', 0)
     ON CONFLICT (phone) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0`,
    [phone, hashCode(sessionSecret, phone, code)],
  );
  await q("DELETE FROM otp_codes WHERE expires_at < now()"); // an unused code doesn't keep a phone number around
  return c.json({ sent: true, demoCode: code });
});

// Step 2: the code. Signs in the student with this number, or saves this number as the current student's login.
app.post("/api/auth/phone/verify", async (c) => {
  const b = await readJson<{ phone?: string; code?: string }>(c);
  const phone = demoPhone(b.phone);
  const code = (b.code ?? "").replace(/\D/g, "");
  if (code.length !== 6) throw new ApiError(400, "Enter the 6-digit code.");
  authLimit(`verify-ip:${clientIp() ?? "anon"}`, 40);
  const otp = await one<{ code_hash: string; expired: boolean; attempts: number }>(
    "SELECT code_hash, expires_at < now() AS expired, attempts FROM otp_codes WHERE phone = $1",
    [phone],
  );
  if (!otp || otp.expired) throw new ApiError(400, "That code expired. Send a new one.");
  if (otp.attempts >= 5) throw new ApiError(429, "Too many wrong codes. Send a new one.");
  if (!sameHash(otp.code_hash, hashCode(sessionSecret, phone, code))) {
    await q("UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = $1", [phone]);
    throw new ApiError(400, "That code isn't right.");
  }
  await q("DELETE FROM otp_codes WHERE phone = $1", [phone]);

  const existing = await one<Account>("SELECT id, student_id, phone, email FROM accounts WHERE phone = $1", [phone]);
  if (existing) return signIn(c, existing, "phone");
  const studentId = await currentStudent(c);
  if (!studentId) throw new ApiError(404, "No account with this number yet. Join as a student first, then save your login.");
  const mine = await one<Account>("SELECT id, student_id, phone, email FROM accounts WHERE student_id = $1", [studentId]);
  const account = mine
    ? await one<Account>("UPDATE accounts SET phone = $2 WHERE id = $1 RETURNING id, student_id, phone, email", [mine.id, phone])
    : await one<Account>("INSERT INTO accounts (student_id, phone) VALUES ($1, $2) RETURNING id, student_id, phone, email", [studentId, phone]);
  return signIn(c, account!, "phone");
});

app.post("/api/auth/email/signup", async (c) => {
  const b = await readJson<{ email?: string; password?: string }>(c);
  const email = normalizeEmail(b.email);
  const password = typeof b.password === "string" ? b.password : "";
  if (!email) throw new ApiError(400, "Enter a valid email.");
  if (password.length < 10 || password.length > 128) throw new ApiError(400, "Use a password of 10 to 128 characters.");
  // Staff logins are never self-registered: an admin email signs in with ADMIN_PASSWORD_HASH (see /email/signin).
  if (isAdminEmail(email)) throw new ApiError(403, "This is a staff email. Use \"I already have a login: sign in\" instead.");
  authLimit(`signup-ip:${clientIp() ?? "anon"}`, 10);
  if (await one("SELECT 1 FROM accounts WHERE email = $1", [email])) throw new ApiError(409, "That email already has a login. Sign in instead.");
  const studentId = await currentStudent(c);
  if (!studentId) throw new ApiError(400, "Join as a student first, then save your login.");
  const hash = await hashPassword(password);
  const mine = studentId ? await one<Account>("SELECT id, student_id, phone, email FROM accounts WHERE student_id = $1", [studentId]) : undefined;
  if (mine?.email) throw new ApiError(409, "You already have an email login.");
  const account = mine
    ? await one<Account>("UPDATE accounts SET email = $2, password_hash = $3 WHERE id = $1 RETURNING id, student_id, phone, email", [mine.id, email, hash])
    : await one<Account>("INSERT INTO accounts (student_id, email, password_hash) VALUES ($1, $2, $3) RETURNING id, student_id, phone, email", [studentId, email, hash]);
  return signIn(c, account!, "email");
});

app.post("/api/auth/email/signin", async (c) => {
  const b = await readJson<{ email?: string; password?: string }>(c);
  const email = normalizeEmail(b.email);
  const password = typeof b.password === "string" ? b.password : "";
  authLimit(`signin-ip:${clientIp() ?? "anon"}`, 20);
  if (email) authLimit(`signin-email:${email}`, 10);
  const a = email ? await one<Account & { password_hash: string | null }>("SELECT id, student_id, phone, email, password_hash FROM accounts WHERE email = $1", [email]) : undefined;
  // Staff (ADMIN_EMAILS) sign in with ADMIN_PASSWORD_HASH, a scrypt string set on Netlify (make one with
  // `node scripts/hash-password.mjs`). It is always the one checked, so changing it on Netlify changes the password;
  // the first sign-in creates the staff login.
  const staff = isAdminEmail(email) && (!a || !a.student_id);
  const adminHash = staff ? process.env.ADMIN_PASSWORD_HASH?.trim() || undefined : undefined;
  const ok = await verifyPassword(password, (staff ? adminHash : a?.password_hash) ?? DUMMY_HASH);
  if (!ok || (!a && !adminHash)) throw new ApiError(401, "Wrong email or password.");
  const account = a ?? (await one<Account>("INSERT INTO accounts (email, password_hash) VALUES ($1, $2) RETURNING id, student_id, phone, email", [email, adminHash]))!;
  return signIn(c, account, "email");
});

app.post("/api/auth/signout", (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ signedOut: true });
});

// ---------- admin dashboard ----------
// Only for logins whose email is in ADMIN_EMAILS; everyone else gets a 404.
const requireAdmin = async (c: Context, next: () => Promise<void>) => {
  const a = await currentAccount(c);
  // Admin is only a staff login (no student) for an ADMIN_EMAILS address, created from ADMIN_PASSWORD_HASH: a
  // student login whose email is later added to the list is not an admin.
  if (!a || a.student_id || !isAdminEmail(a.email)) throw new ApiError(404, "Not found.");
  await next();
};
app.use("/api/admin/*", requireAdmin);
app.get("/api/admin/overview", async (c) => {
  await audit(null, "system", "admin.view", {});
  const [overview, card] = await Promise.all([adminOverview(), readTool("get_bilt_card_account_summary")]);
  const b = card.data;
  return c.json({
    ...overview,
    // Every student shares the one demo Bilt account (F1), so this is that account's card, labelled as such.
    biltCard: { source: card.source, balance: b.currentBalance, availableCredit: b.availableCredit, creditLimit: b.creditLimit, paymentDueDate: b.paymentDueDate },
    generatedAt: new Date().toISOString(),
  });
});
app.post("/api/admin/demo-data", async (c) => {
  await audit(null, "system", "admin.demo_data", {});
  return c.json(await loadDemoData(CONSENT_VERSION));
});

// ---------- referral and ratings ----------
// Invite classmates: one share link per student, and how many classmates joined through it (never who).
app.use("/api/invites", requireStudent);
app.get("/api/invites", async (c) => {
  const code = await inviteLinkFor(c.var.studentId);
  if (!code) throw new ApiError(404, "No such student.");
  const { joined, joinedAllTime } = await inviteSummary(c.var.studentId);
  // The app adds the site's address: behind Netlify, the request URL here isn't always the public one.
  return c.json({ code, path: `/join?ref=${code}`, joined, joinedAllTime });
});

// Housing referral (server/referrals.ts): a Bilt member moving out refers another existing Bilt member to rent their
// place. Both sides must be Bilt members; one code, one person. The landing page preview is public.
app.get("/api/referrals/preview/:code", async (c) => {
  const preview = await housingReferralPreview(c.req.param("code"));
  if (!preview) throw new ApiError(404, "This referral link isn't valid.");
  return c.json(preview);
});
app.use("/api/referrals", requireStudent);
app.use("/api/referrals/accept", requireStudent);
app.post("/api/referrals/accept", async (c) => {
  const { code } = await readJson<{ code?: string }>(c);
  return c.json({ result: await acceptHousingReferral(c.var.studentId, code) });
});
app.use("/api/me/bilt-member", requireStudent);
app.post("/api/me/bilt-member", async (c) => {
  const { member } = await readJson<{ member?: boolean }>(c);
  if (typeof member !== "boolean") throw new ApiError(400, "member must be true or false.");
  await setBiltMember(c.var.studentId, member);
  return c.json({ biltMember: member });
});
app.get("/api/referrals", async (c) => {
  const mine = await q(
    "SELECT code, property, status, points, created_at, accepted_at FROM referrals WHERE student_id = $1 ORDER BY created_at DESC",
    [c.var.studentId],
  );
  const bilt = await readTool("get_referral_summary");
  return c.json({ referrals: mine, biltCardReferrals: bilt.data, source: bilt.source });
});

app.post("/api/referrals", async (c) => {
  const { property } = await readJson<{ property?: string }>(c);
  const label = (property ?? "").trim();
  if (!label || label.length > 80) throw new ApiError(400, "Which building are you moving out of? (up to 80 characters)");
  if (!(await isBiltMember(c.var.studentId))) {
    throw new ApiError(409, "Housing referrals are between Bilt members. Add your Bilt account first.");
  }
  const me = await one<{ display_name: string }>("SELECT display_name FROM students WHERE id = $1", [c.var.studentId]);
  const code = `${(me?.display_name ?? "BILT").replace(/[^A-Za-z]/g, "").slice(0, 6).toUpperCase() || "BILT"}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const row = await one("INSERT INTO referrals (student_id, code, property) VALUES ($1, $2, $3) RETURNING code, property, status, points", [
    c.var.studentId,
    code,
    label,
  ]);
  await audit(c.var.studentId, "student", "referral.create", {});
  return c.json(row);
});

// Tenant -> property manager only: yes/no answers, no free text. One rating per student per manager.
const RATING_MIN_SHOWN = 5;
app.use("/api/ratings", requireStudent);
app.post("/api/ratings", async (c) => {
  const b = await readJson<{ propertyManager?: string; repairsWithin7Days?: boolean; depositReturnedWithin30Days?: boolean }>(c);
  const pm = (b.propertyManager ?? "").trim();
  if (!pm || pm.length > 80) throw new ApiError(400, "Name the property manager (up to 80 characters).");
  if (typeof b.repairsWithin7Days !== "boolean" || typeof b.depositReturnedWithin30Days !== "boolean")
    throw new ApiError(400, "Answer both questions.");
  const answers = JSON.stringify({ repairsWithin7Days: b.repairsWithin7Days, depositReturnedWithin30Days: b.depositReturnedWithin30Days });
  // One rating per student per manager (unique index, migration 0005): a second rating replaces the first.
  await q(
    `INSERT INTO ratings (student_id, direction, property_manager, answers) VALUES ($1, 'tenant_to_manager', $2, $3::jsonb)
     ON CONFLICT (student_id, direction, lower(property_manager)) DO UPDATE SET answers = EXCLUDED.answers`,
    [c.var.studentId, pm, answers],
  );
  await audit(c.var.studentId, "student", "rating.create", {});
  return c.json({ ok: true });
});

app.get("/api/ratings/summary", async (c) => {
  const pm = (c.req.query("propertyManager") ?? "").trim();
  if (!pm) throw new ApiError(400, "propertyManager is required.");
  const [row] = await q<{ n: number; repairs: number; deposit: number }>(
    `SELECT count(*)::int AS n,
            coalesce(avg(((answers->>'repairsWithin7Days')::boolean)::int), 0)::float AS repairs,
            coalesce(avg(((answers->>'depositReturnedWithin30Days')::boolean)::int), 0)::float AS deposit
     FROM ratings WHERE direction = 'tenant_to_manager' AND lower(property_manager) = lower($1)`,
    [pm],
  );
  // Too few answers to be fair or anonymous: show only the count.
  if (row.n < RATING_MIN_SHOWN) return c.json({ n: row.n, repairs: null, deposit: null });
  return c.json(row);
});

export default app;
