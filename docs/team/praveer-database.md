# Praveer's database lane (added Sat Dec 12, 6:40 PM)

Tarun moved the database layer to you. Do this **before** the pitch deck. Target: steps 1-5 done by **Sun 12:30 AM**, because the app's onboarding must be stored in the database by Sun 1 AM.

## Who owns what
| Owner | Files |
|---|---|
| Tarun's build session (frozen foundation) | `netlify/database/migrations/0001_init.sql`, `server/db.ts`, `server/crypto.ts`, all routes in `server/app.ts`, the Expo app in `src/` |
| **You** | migrations `0002` onward, `server/retention.ts`, `server/seed.ts`, `docs/data-model.md`, the `partner_deal_state` upsert inside `whop/` |

Never edit `0001_init.sql`; Netlify applies migrations in order, and changing an applied one breaks deploys. Every schema change is a new migration.

## Step 0: get the foundation
Tarun's build session is pushing `0001_init.sql`, `server/db.ts` and `server/crypto.ts` to `main`. Then:
```bash
git fetch origin && git merge origin/main
```
Read `0001_init.sql` top to bottom before writing anything. If it isn't on `main` yet, ask Tarun.

## Netlify Database facts (from docs.netlify.com, Dec 12)
- Managed Postgres built on Neon. Package `@netlify/database`. Needs Netlify's credit-based plan; Tarun is applying the event credit code.
- Query from server code:
  ```ts
  import { getDatabase } from "@netlify/database";
  const db = getDatabase();
  const rows = await db.sql`SELECT * FROM students WHERE id = ${id}`; // values are parameterized
  ```
  `db.pool` gives a `pg` pool for transactions. The team helper `q(text, params)` in `server/db.ts` wraps it; use that.
- Migrations live in `netlify/database/migrations/` as `<number>_<slug>.sql`, applied in name order on every deploy. A failing migration blocks the deploy. Each deploy preview gets its own database branch; only production deploys touch production data.
- Local: `netlify dev` starts a local Postgres-compatible database. Apply migrations with `netlify database migrations apply`; `netlify database reset` wipes only the local one.
- Tests use `@netlify/database-dev` (in-memory, no network, no secrets), so CI can run them. Point the helper at it with `useDatabase(connectionString)` from `server/db.ts`.
- Do not use `@netlify/neon`, `NETLIFY_DATABASE_URL` or `netlify db init`; those are the retired beta.

## Review of 0001 (Sat 6:40 PM)
**Good, keep:** the status enum with no nationality; first name only (`display_name`); `is_under_21` instead of a birth date; document numbers encrypted with AES-256-GCM (`server/crypto.ts`, versioned for key rotation); no document images; versioned consents; written reasons on every card decision; Passport shares that expire and can be revoked; an audit log with no personal data.

**Fix in your migration `0002_retention_and_disputes.sql`:**
1. **Records the law says to keep must survive "delete my data".** `consents` and `secured_cards` use `ON DELETE CASCADE`. The deposit pledge is the proof that the student agreed to the security interest (Reg Z 12 CFR 1026.12(d), comment 12(d)(2)-1). Card decisions with their reasons are credit-application records (Reg B 12 CFR 1002.12, which as far as we know requires keeping them about 25 months after the decision: **verify the exact period on consumerfinance.gov before writing it into any doc**). Change both foreign keys to `ON DELETE SET NULL` and add `retain_until date NOT NULL`, the same pattern `identity_checks` already uses.
2. **Disputes need an outcome.** `rental_passport_items` records `disputed_at` and a note but not a result. FCRA (15 USC 1681s-2) expects a dispute to be investigated and resolved. Add `dispute_status` (`open`, `corrected`, `confirmed`) and `resolved_at`.
3. **Property-manager facts about a tenant must be visible and disputable.** Today a manager-to-tenant rating sits in `ratings`, where the student can't dispute it. Store those facts as `rental_passport_items` with `source = 'property_manager'`, and limit `ratings.direction` to `tenant_to_manager`. This is also the cleaner credit-reporting story: tenants only ever see objective, disputable facts about themselves.
4. **Where the full identity record lives.** `identity_checks` has the document description but not the student's legal name, birth date or address, which the bank identity rule (31 CFR 1020.220) also requires. Don't add them. Add `vendor_reference text` and document in `docs/data-model.md`: in production the partner bank or identity vendor runs the check and holds the full record; Bilt Campus keeps only the result, that reference and the document description. That is less personal data in Bilt's hands.
5. Add indexes on `student_id` for `ratings`, `referrals`, `orders`.

## What to build
1. **`0002_retention_and_disputes.sql`** with fixes 1-5. Write it so it applies cleanly on top of 0001 (`ALTER TABLE ... DROP CONSTRAINT ... ADD CONSTRAINT`, `ADD COLUMN ... DEFAULT`).
2. **`server/retention.ts`**:
   - `deleteMyData(studentId)`: closes any open secured card (status `closed`, `closed_at`), sets `retain_until` on records the law keeps (extend `identity_checks.retain_until` to 5 years after the close), withdraws consents, deletes everything else for that student (Passport items, shares, ratings, referrals, the `students` row), and writes one `audit_log` entry with no personal data. All in one transaction (`db.pool`).
   - `purgeExpired(today)`: deletes retained rows whose `retain_until` has passed and that no longer point to a student.
   - A Netlify scheduled function (check docs.netlify.com for the current scheduled-functions syntax) that calls `purgeExpired` daily.
3. **`server/seed.ts`**: 3 fictional demo students (an F-1 student at NYU, a U.S. citizen at Rutgers, an under-21 student with a cosigner path), each with consents, a card decision with reasons, and a few Passport items. Names are made up and the documents are clearly sample (`method = 'sample_document_demo'`). Running it twice must not duplicate rows.
4. **Partner switches:** in `whop/`, after `onWhopEvent` returns a `PartnerDeal`, upsert `partner_deal_state` (`INSERT ... ON CONFLICT (partner_id) DO UPDATE`) and write an `audit_log` row with actor `whop`.
5. **Tests** with `node --test` and `@netlify/database-dev`: migrations apply on an empty database; `deleteMyData` keeps the pledge, the card decision and the identity record but removes everything else; `purgeExpired` removes only expired orphans; seed is idempotent; the partner upsert flips `active`. `npm test` must pass so team CI goes green. Its log is Issue #1.
6. **`docs/data-model.md`**, for judge questions. One table per data category: what we store, why (which rule), how it's protected, how long we keep it, and what we never store (document images, nationality, full birth date, personal data in logs or AI prompts). End with short answers to: "Where is student data stored?", "What happens when a student deletes their account?", "Why do you keep anything after deletion?", "Who can see a tenant's ratings?", "How are passport numbers protected?". Cite `docs/compliance-framework.md`; don't add legal claims you haven't checked.

## Rules
- All SQL through `q(text, params)` or `db.sql` tagged templates; never build SQL with string concatenation.
- No personal data in `audit_log.detail`, console logs, test names or Langfuse traces.
- `DATA_ENCRYPTION_KEY` (32 random bytes, base64) goes in `.env` only. Generate it locally with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`; Tarun sets the Netlify one.
- Commit to `praveer/dev`, push often, open a pull request into `main` when steps 1-5 pass, and tell Tarun.
- No AI attribution in commits, PRs, code or docs.
