// Data retention: "delete my data" and the daily purge.
//
// The work happens in two Postgres functions from migration 0002 (delete_student_data, purge_expired). Each call
// is one statement, so it is atomic: everything happens, or nothing does. What is kept and for how long, with the
// rule behind each, is documented in the migration and in docs/data-model.md.

import { one } from "./db.ts";

export interface DeleteResult {
  deleted: true;
  /** True when a card account was opened, so the CIP record is kept (detached) for 5 years after closing. */
  keptCipRecord: boolean;
  kept: { identityChecks: number; cardDecisions: number; depositPledges: number };
  removed: {
    consents: number;
    passportItems: number;
    passportShares: number;
    ratings: number;
    referrals: number;
    /** The student's own invite links (migration 0003). */
    inviteLinks: number;
    /** Signups through those links, plus the record of whose link the student joined through. */
    inviteSignups: number;
  };
}

export interface PurgeResult {
  identityChecks: number;
  consents: number;
  cardDecisions: number;
  /** Detached audit rows older than 25 months (migration 0005). */
  auditEntries: number;
  /** Abandoned orders (migration 0006): failed, cancelled or never sent to Checkout after a day; a Checkout order never confirmed after 30 days. */
  unpaidOrders: number;
  /** The date the purge compared retain_until against, YYYY-MM-DD. */
  asOf: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in UTC, YYYY-MM-DD. */
export function todayUtc(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Deletes a student's data. Records the law requires keeping (the CIP record if a card account was opened, card
 * decisions with their reasons, and the deposit pledge behind them) are detached from the student and kept until
 * their retain_until date; everything else is deleted. Any open card is closed first.
 * Returns null if there is no such student.
 */
export async function deleteMyData(studentId: string, today: string = todayUtc()): Promise<DeleteResult | null> {
  if (!UUID.test(studentId)) return null;
  assertDate(today);
  const row = await one<{ result: DeleteResult | null }>("SELECT delete_student_data($1::uuid, $2::date) AS result", [
    studentId,
    today,
  ]);
  return row?.result ?? null;
}

/** Deletes detached records whose retain_until is before `today`, skipping any on legal hold. */
export async function purgeExpired(today: string = todayUtc()): Promise<PurgeResult> {
  assertDate(today);
  const row = await one<{ result: PurgeResult }>("SELECT purge_expired($1::date) AS result", [today]);
  if (!row) throw new Error("purge_expired returned no row");
  return row.result;
}

function assertDate(value: string) {
  if (!ISO_DATE.test(value)) throw new Error("Dates must be YYYY-MM-DD.");
}
