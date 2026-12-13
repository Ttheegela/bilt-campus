// Demo data: 3 fictional students for the demo and for judges. Safe to run any number of times: every row has a
// fixed id and is inserted with ON CONFLICT DO NOTHING, so a second run adds nothing.
//
// Run against the local database (with `netlify dev` running and migrations applied). The local database's
// address isn't in .env, and `netlify dev:exec` doesn't pass it, so read it from the CLI first:
//   export NETLIFY_DB_URL="$(npx netlify-cli@latest database status --show-credentials --json | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).database.connectionString')"
//   node --env-file=.env server/seed.ts
// .env must have DATA_ENCRYPTION_KEY (the same one the server uses, so the app can read the sample documents).
//
// Names are made up, first names only. Documents are sample documents (method 'sample_document_demo') with
// numbers that start with "SAMPLE". Card decisions come from the real card engine, so the reasons match the app.

import { pathToFileURL } from "node:url";

import { decideSecuredCard, type CardApplication } from "./card-engine.ts";
import { encrypt } from "./crypto.ts";
import { audit, closeDatabase, q } from "./db.ts";

type ConsentType = "privacy_notice" | "rent_reporting" | "deposit_pledge";
type DocType = "passport" | "i20" | "us_drivers_license" | "us_passport" | "green_card";

interface PassportItemSeed {
  kind: "on_time_rent" | "lease_completed" | "move_out_inspection";
  source: "bilt_rent_history" | "property_manager";
  period: string;
  passed: boolean;
  reportedBy?: string;
  /** A resolved dispute, to show the dispute flow. */
  dispute?: { note: string; status: "corrected" | "confirmed" };
}

interface StudentSeed {
  n: number;
  displayName: string;
  campus: "nyu" | "rutgers-nb";
  status: "us_citizen" | "permanent_resident" | "student_visa";
  isUnder21: boolean;
  statusRecheckOn: string | null;
  documents: { type: DocType; number: string; country: string; expiresOn: string }[];
  consents: ConsentType[];
  /** Applications in order; each becomes one card decision row. */
  applications: Omit<CardApplication, "identityVerified" | "pledgeAccepted">[];
  passport: PassportItemSeed[];
}

export const DEMO_STUDENTS: readonly StudentSeed[] = [
  {
    // F-1 student at NYU: passport + I-20 instead of an SSN.
    n: 1,
    displayName: "Mei",
    campus: "nyu",
    status: "student_visa",
    isUnder21: false,
    statusRecheckOn: "2028-05-31",
    documents: [
      { type: "passport", number: "SAMPLEP0001", country: "UTO", expiresOn: "2031-08-14" },
      { type: "i20", number: "SAMPLEN0000000001", country: "USA", expiresOn: "2028-05-31" },
    ],
    consents: ["privacy_notice", "rent_reporting", "deposit_pledge"],
    applications: [{ depositCents: 500_00, isUnder21: false, hasIndependentIncome: false, hasCosigner21: false, onTimeRentPayments: 3 }],
    passport: [
      { kind: "on_time_rent", source: "bilt_rent_history", period: "2026-09", passed: true },
      { kind: "on_time_rent", source: "bilt_rent_history", period: "2026-10", passed: true },
      { kind: "on_time_rent", source: "bilt_rent_history", period: "2026-11", passed: true },
    ],
  },
  {
    // U.S. citizen at Rutgers New Brunswick, with a property-manager fact and a resolved dispute.
    n: 2,
    displayName: "Jordan",
    campus: "rutgers-nb",
    status: "us_citizen",
    isUnder21: false,
    statusRecheckOn: null,
    documents: [{ type: "us_drivers_license", number: "SAMPLED0002", country: "USA", expiresOn: "2030-03-02" }],
    consents: ["privacy_notice", "rent_reporting", "deposit_pledge"],
    applications: [{ depositCents: 300_00, isUnder21: false, hasIndependentIncome: false, hasCosigner21: false, onTimeRentPayments: 2 }],
    passport: [
      { kind: "on_time_rent", source: "bilt_rent_history", period: "2026-10", passed: true,
        dispute: { note: "Paid on the 1st; the late flag was a processing delay.", status: "corrected" } },
      { kind: "on_time_rent", source: "bilt_rent_history", period: "2026-11", passed: true },
      { kind: "lease_completed", source: "property_manager", period: "2025-26 lease", passed: true,
        reportedBy: "Sample Property Co. (fictional)" },
    ],
  },
  {
    // Under 21: first declined under Reg Z 1026.51(b), then approved with a cosigner aged 21+.
    n: 3,
    displayName: "Sam",
    campus: "nyu",
    status: "us_citizen",
    isUnder21: true,
    statusRecheckOn: null,
    documents: [{ type: "us_passport", number: "SAMPLEU0003", country: "USA", expiresOn: "2034-06-20" }],
    consents: ["privacy_notice", "deposit_pledge"],
    applications: [
      { depositCents: 200_00, isUnder21: true, hasIndependentIncome: false, hasCosigner21: false, onTimeRentPayments: 0 },
      { depositCents: 200_00, isUnder21: true, hasIndependentIncome: false, hasCosigner21: true, onTimeRentPayments: 0 },
    ],
    passport: [],
  },
];

/** Fixed, recognizable ids so a re-run hits ON CONFLICT instead of adding rows. */
export function seedId(student: number, kind: number, item = 0): string {
  const hex = (v: number, len: number) => v.toString(16).padStart(len, "0");
  return `b17c5eed-${hex(student, 4)}-4${hex(kind, 3)}-8000-${hex(item, 12)}`;
}
/** Must equal CONSENT_VERSION in server/app.ts; a test checks this. */
export const SEED_CONSENT_VERSION = "2026-12-12";

const KIND = { student: 0, identity: 1, consent: 2, card: 3, passport: 4, invite: 5 } as const;

/** Mei's invite link; Sam (also at NYU) joined through it, so "1 classmate joined" shows in the demo. */
export const DEMO_INVITE = { owner: 1, code: "BC-5EED0001", joined: [3] } as const;

export interface SeedResult {
  studentsAdded: number;
}

export async function seed(): Promise<SeedResult> {
  let studentsAdded = 0;
  for (const s of DEMO_STUDENTS) {
    const studentId = seedId(s.n, KIND.student);
    const added = await q(
      `INSERT INTO students (id, display_name, campus, status, is_under_21, status_recheck_on, bilt_member)
       VALUES ($1, $2, $3, $4, $5, $6, true) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [studentId, s.displayName, s.campus, s.status, s.isUnder21, s.statusRecheckOn],
    );
    studentsAdded += added.length;

    for (const [i, d] of s.documents.entries()) {
      await q(
        `INSERT INTO identity_checks (id, student_id, doc_type, issuing_country_enc, document_number_enc, expires_on,
                                      method, result, retain_until)
         VALUES ($1, $2, $3, $4, $5, $6, 'sample_document_demo', 'verified', (now() + interval '5 years')::date)
         ON CONFLICT (id) DO NOTHING`,
        [seedId(s.n, KIND.identity, i), studentId, d.type, encrypt(d.country), encrypt(d.number), d.expiresOn],
      );
    }

    for (const [i, type] of s.consents.entries()) {
      await q(
        `INSERT INTO consents (id, student_id, type, version) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
        [seedId(s.n, KIND.consent, i), studentId, type, SEED_CONSENT_VERSION],
      );
    }

    // Applications in order; an approval closes the earlier approved card, as /api/card/apply does.
    for (const [i, app] of s.applications.entries()) {
      const decision = decideSecuredCard({ ...app, identityVerified: true, pledgeAccepted: s.consents.includes("deposit_pledge") });
      const later = s.applications.slice(i + 1).some((next) =>
        decideSecuredCard({ ...next, identityVerified: true, pledgeAccepted: true }).status === "approved");
      const status = decision.status === "approved" && later ? "closed" : decision.status;
      await q(
        `INSERT INTO secured_cards (id, student_id, deposit_cents, limit_cents, status, reasons, created_at, closed_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, now() - make_interval(mins => $7), CASE WHEN $5 = 'closed' THEN now() END)
         ON CONFLICT (id) DO NOTHING`,
        [
          seedId(s.n, KIND.card, i),
          studentId,
          decision.depositCents,
          decision.limitCents,
          status,
          JSON.stringify({ reasons: decision.reasons, nextStep: decision.nextStep }),
          (s.applications.length - i) * 10,
        ],
      );
    }

    for (const [i, p] of s.passport.entries()) {
      await q(
        `INSERT INTO rental_passport_items (id, student_id, kind, source, period, passed, reported_by,
                                            disputed_at, dispute_note, dispute_status, resolved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7,
                 CASE WHEN $8::text IS NULL THEN NULL ELSE now() - interval '3 days' END, $9,
                 $8::text, CASE WHEN $8::text IS NULL THEN NULL ELSE now() - interval '1 day' END)
         ON CONFLICT DO NOTHING`,
        [seedId(s.n, KIND.passport, i), studentId, p.kind, p.source, p.period, p.passed, p.reportedBy ?? null,
          p.dispute?.status ?? null, p.dispute?.note ?? null],
      );
    }
  }

  const inviteId = seedId(DEMO_INVITE.owner, KIND.invite);
  await q(
    "INSERT INTO invite_links (id, student_id, code) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    [inviteId, seedId(DEMO_INVITE.owner, KIND.student), DEMO_INVITE.code],
  );
  for (const n of DEMO_INVITE.joined) {
    await q("INSERT INTO invite_signups (student_id, invite_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [
      seedId(n, KIND.student),
      inviteId,
    ]);
  }
  if (studentsAdded > 0) await audit(null, "system", "seed.demo", { studentsAdded });
  return { studentsAdded };
}

// `node server/seed.ts` runs it; importing it (tests) does not.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const missing = ["NETLIFY_DB_URL", "DATA_ENCRYPTION_KEY"].filter((name) => !process.env[name]);
  if (missing.length) {
    console.error(`seed: ${missing.join(" and ")} not set. See the run steps at the top of server/seed.ts.`);
    process.exit(1);
  }
  try {
    console.log(`seed: ${JSON.stringify(await seed())}`);
  } finally {
    await closeDatabase();
  }
}
