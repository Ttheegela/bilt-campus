// Student-to-student invite links ("Invite classmates"). Schema and rules: migration 0003_invite_links.sql.
//
// A student shares one link, /join?ref=BC-XXXXXXXX, with any number of classmates. A classmate who signs up through
// it is recorded once. The inviter sees how many joined, never who. Nothing here awards points: Bilt pays
// member-get-member rewards.

import { one, q } from "./db.ts";

export type RedeemResult =
  | "joined"
  | "unknown_code"
  | "revoked"
  | "own_code"
  | "already_joined"
  | "too_late"
  | "unknown_student";

export interface InviteSummary {
  /** The active code, or null if the student hasn't asked for one yet. */
  code: string | null;
  /** Classmates who joined through the active link. */
  joined: number;
  /** Classmates who joined through any of the student's links, revoked ones included. */
  joinedAllTime: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^BC-[0-9A-F]{8}$/;

/** Normalizes a code from a link or typed by hand ("bc-1a2b3c4d " -> "BC-1A2B3C4D"); null if it can't be one. */
export function normalizeInviteCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The share link for a code, on the given site origin, e.g. https://example.netlify.app/join?ref=BC-1A2B3C4D. */
export function inviteUrl(origin: string, code: string): string {
  const url = new URL("/join", origin);
  url.searchParams.set("ref", code);
  return url.toString();
}

/** The student's active invite code, created on first ask. Null if there is no such student. */
export async function inviteLinkFor(studentId: string): Promise<string | null> {
  if (!UUID.test(studentId)) return null;
  const row = await one<{ code: string | null }>("SELECT invite_link_for($1::uuid) AS code", [studentId]);
  return row?.code ?? null;
}

/**
 * Records that a newly signed-up student came through an invite link. Call it right after onboarding creates the
 * student. It never throws for a bad code: show nothing, or a short note, and let onboarding continue.
 */
export async function redeemInvite(studentId: string, code: unknown): Promise<RedeemResult> {
  if (!UUID.test(studentId)) return "unknown_student";
  const normalized = normalizeInviteCode(code);
  if (!normalized) return "unknown_code";
  const row = await one<{ result: RedeemResult }>("SELECT redeem_invite($1::uuid, $2) AS result", [studentId, normalized]);
  return row!.result;
}

/** What the inviter sees: their code and how many classmates joined. */
export async function inviteSummary(studentId: string): Promise<InviteSummary> {
  if (!UUID.test(studentId)) return { code: null, joined: 0, joinedAllTime: 0 };
  const row = await one<{ code: string | null; joined: number; joined_all_time: number }>(
    `SELECT (SELECT code FROM invite_links WHERE student_id = $1 AND revoked_at IS NULL) AS code,
            (SELECT count(*)::int FROM invite_signups s JOIN invite_links l ON l.id = s.invite_id
              WHERE l.student_id = $1 AND l.revoked_at IS NULL) AS joined,
            (SELECT count(*)::int FROM invite_signups s JOIN invite_links l ON l.id = s.invite_id
              WHERE l.student_id = $1) AS joined_all_time`,
    [studentId],
  );
  return { code: row?.code ?? null, joined: row?.joined ?? 0, joinedAllTime: row?.joined_all_time ?? 0 };
}

/** Turns off the active link (for example after it leaked). The next inviteLinkFor makes a new one. */
export async function revokeInviteLink(studentId: string): Promise<boolean> {
  if (!UUID.test(studentId)) return false;
  const rows = await q(
    "UPDATE invite_links SET revoked_at = now() WHERE student_id = $1 AND revoked_at IS NULL RETURNING id",
    [studentId],
  );
  if (rows.length > 0) {
    await q("INSERT INTO audit_log (student_id, actor, action, detail) VALUES ($1, 'student', 'invite.revoke', '{}')", [studentId]);
  }
  return rows.length > 0;
}
