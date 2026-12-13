// Housing referral: a Bilt member moving out refers another existing Bilt member to rent their place.
// Both sides must be Bilt members, so the reward stays a Bilt member-get-member reward paid by Bilt, never by the
// property manager (NY RPL 442). One code, one person. Schema and rules: migration 0004_referral_systems.sql.
//
// The other referral system, "Invite friends" (anyone, student or not, joins Bilt Campus), is server/invites.ts.

import { one, q } from "./db.ts";

export type AcceptResult =
  | "accepted"
  | "already_yours"
  | "unknown_code"
  | "own_code"
  | "not_bilt_member"
  | "taken"
  | "unknown_student";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Z]{1,6}-[0-9A-F]{6}$/;

/** Normalizes a housing referral code ("leo-1a2b3c " -> "LEO-1A2B3C"); null if it can't be one. */
export function normalizeReferralCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** Whether the student has said they have a Bilt account (in production: signed in with Bilt). */
export async function isBiltMember(studentId: string): Promise<boolean> {
  if (!UUID.test(studentId)) return false;
  const row = await one<{ bilt_member: boolean }>("SELECT bilt_member FROM students WHERE id = $1", [studentId]);
  return row?.bilt_member ?? false;
}

/** Records that the student has a Bilt account. Returns false if there is no such student. */
export async function setBiltMember(studentId: string, member: boolean): Promise<boolean> {
  if (!UUID.test(studentId)) return false;
  const rows = await q("UPDATE students SET bilt_member = $2 WHERE id = $1 RETURNING id", [studentId, member]);
  if (rows.length > 0) {
    await q("INSERT INTO audit_log (student_id, actor, action, detail) VALUES ($1, 'student', 'bilt_member.set', $2::jsonb)", [
      studentId,
      JSON.stringify({ member }),
    ]);
  }
  return rows.length > 0;
}

/** What the landing page shows before accepting: the building the referrer named, and whether it can still be taken. */
export async function housingReferralPreview(code: unknown): Promise<{ property: string; open: boolean } | null> {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return null;
  const row = await one<{ property: string; open: boolean }>(
    "SELECT property, (referred_student_id IS NULL AND accepted_at IS NULL) AS open FROM referrals WHERE code = $1",
    [normalized],
  );
  return row ?? null;
}

/** Accepts a housing referral for a signed-in student. Never throws for a bad code. */
export async function acceptHousingReferral(studentId: string, code: unknown): Promise<AcceptResult> {
  if (!UUID.test(studentId)) return "unknown_student";
  const normalized = normalizeReferralCode(code);
  if (!normalized) return "unknown_code";
  const row = await one<{ result: AcceptResult }>("SELECT accept_housing_referral($1::uuid, $2) AS result", [studentId, normalized]);
  return row!.result;
}
