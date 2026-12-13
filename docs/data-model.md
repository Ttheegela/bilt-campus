# Bilt Campus: data model and retention

Sat Dec 12, updated Sun Dec 13 for 0005, 0006 and 0007. Schema: `netlify/database/migrations/0001_init.sql`, `0002_retention_and_disputes.sql`, `0003_invite_links.sql`, `0004_referral_systems.sql`, `0005_data_review.sql`, `0006_order_purge.sql` and `0007_accounts_admin.sql`. Rules: `docs/compliance-framework.md`. Not legal advice; this is how the product is designed to fit the rules it cites. Retention periods for Reg B and Reg Z were read on consumerfinance.gov on Dec 12.

## Where the data lives
- **Netlify Database**: managed Postgres, reached only from server code (`server/`), never from the app in the browser or on the phone.
- Every query is parameterized (`q(text, params)` in `server/db.ts`). SQL is never built from strings.
- Passport, SEVIS and license numbers, and the passport's issuing country, are encrypted by the app before they reach the database: AES-256-GCM with a fresh IV per value and a versioned format for key rotation (`server/crypto.ts`). The key is in an environment variable, never in the repo. Screens show only the last 4 characters.

## What we store, why, and for how long

| Data (table) | What we store | Why | How it's protected | How long |
|---|---|---|---|---|
| Student profile (`students`) | First name only, student or not, the school they picked with its coordinates (students only; any U.S. school), the sample-partner area if the school is in one (`campus`: NYU or Rutgers–New Brunswick, else empty), "citizenship or immigration status", under-21 yes/no, the I-20 program end date, Bilt member yes/no | Reg B 1002.5(e) lets a lender ask immigration status; Reg Z 1026.51(b) needs to know who is under 21 | No nationality or country column; no birth date, only under-21 | Until the student deletes their data |
| Identity check (`identity_checks`) | Document type (passport, I-20, DS-2019, U.S. license or passport, green card), number and issuing country (both encrypted), expiry, method, result, date, the identity vendor's reference | Bank identity rule, 31 CFR 1020.220(a)(2)-(3) | Encrypted fields; no images; no legal name, birth date or address | 5 years after it is made. If a card account was opened, 5 years after the account closes. If none was opened and the student deletes their data, deleted at once |
| Consents (`consents`) | Privacy notice, rent-reporting opt-in, deposit pledge: version, accepted and withdrawn dates | GLBA privacy notice; FCRA: rent reporting is opt-in; Reg Z 1026.12(d): the pledge is the student's agreement that the deposit secures the card | No free text | Privacy and rent-reporting consents: until the student deletes their data. The deposit pledge: as long as the card records it backs |
| Card decisions (`secured_cards`) | Deposit, limit, approved/declined/closed, the written reasons, dates | Reg B 1002.9: specific reasons for every decision, made by code, never by AI | Reasons are fixed text from `server/card-engine.ts`; at most one open (approved) card per student, enforced by a unique index | At least 25 months after the decision (Reg B 1002.12(b)(1)); a closed account at least 2 years after closing (Reg Z 1026.25(a)); whichever is later |
| Rental Passport (`rental_passport_items`) | Objective facts: on-time rent, lease completed, move-out inspection passed; who reported it (`source`: the student's own linked Bilt account, the demo Bilt account, a property manager, or a sample); dispute status and outcome. Until real sign-in links a student to their own Bilt account, on-time rent comes from the one demo account and is stored as `demo_bilt_account` | FCRA 15 USC 1681s-2: accurate facts, disputes investigated and resolved | No ratings or scores of tenants; property-manager facts name who reported them, so the student knows whom to dispute | Until the student deletes their data |
| Passport shares (`passport_shares`) | Share token, recipient, expiry, revoked date | The student shares per application | Expire; revocable | Until the student deletes their data |
| Ratings (`ratings`) | Tenant-to-property-manager answers (yes/no or day counts) | Tenants rate managers on repairs and deposit returns | Database allows tenant-to-manager only, and one rating per student per manager (a second one replaces the first) | Until the student deletes their data |
| Housing referrals (`referrals`) | Code, the building the referrer named, status, points; who accepted it and when | A Bilt member moving out refers another existing Bilt member to rent their place. Both must be Bilt members, so it stays a member-get-member reward paid by Bilt, never by the property manager (NY RPL 442) | One person per code; never your own place; the referrer sees "accepted", not who; no friend's contact details | Until the referrer deletes their data. If the friend deletes theirs, the referral stays taken with the link to them removed |
| Invite links (`invite_links`, `invite_signups`), for anyone new to Bilt, students or not | One active random code per student (`BC-` + 8 characters, no name); which student joined through which link, and when | Students invite classmates; the reward is a Bilt member-get-member reward, paid by Bilt | The inviter sees a count of classmates who joined, never who; a student joins through one link at most, never their own, and only right after signing up | Until either student deletes their data |
| Orders (`orders`) | Deal, amount, Bilt Checkout reference, status | Prepaid deals sold through Bilt Checkout | Never a card number; Checkout handles payment | Paid orders: kept as sales records, with the link to the student removed when they delete their data. Orders that failed, were cancelled or never reached Bilt Checkout: deleted a day after they were made. An order sent to Checkout but never confirmed (the student may have paid and closed the tab): kept 30 days so it can still be confirmed |
| Logins (`accounts`) | A student's saved login: phone number (E.164) and/or email, and a scrypt hash of the password (never the password). Staff logins (admins) have an email and no student. When it was made and last used; whether it is a demo login | Sign-in: a student gets their profile back on another device; admins open the dashboard | Phone sign-in takes only the fictional 555-0100 to 555-0199 numbers while the code is shown on screen, so no real phone number is stored yet. Emails lower-cased and unique. Admins are only the emails in `ADMIN_EMAILS`, with the password from `ADMIN_PASSWORD_HASH`; they can't sign up. Masked on every screen; never in the audit log, Langfuse or AI prompts | Until the student deletes their data (the login is deleted with the profile) |
| One-time codes (`otp_codes`) | Phone number, an HMAC of the 6-digit code, expiry, wrong tries | Phone sign-in | Only a hash of the code; 10 minutes, 5 tries, single use | Deleted when used; expired codes are deleted on the next code request |
| Concierge usage (`concierge_usage`) | Per answer: tokens in and out, estimated cost, tool calls, model, school name, time | The admin dashboard's token spend | No question or answer text | Kept as usage counts; the link to the student is removed when they delete their data |
| Sample spending by school (`sample_school_spend`) | School, category, month, students, spend, transactions | The admin dashboard's spending-by-school view | Sample numbers written in the migration, labelled "Sample data"; no student's spending | While the demo runs |
| Partner deals (`partner_deal_state`) | Partner id, on/off, Whop membership id | Whop Campus Partner webhook | Business data, no personal data | While the partner exists |
| Audit log (`audit_log`) | Who (student, system, Whop...), what, when, counts and outcomes | Shows what happened without exposing anyone | No personal data in `detail`; tests check this. When a student deletes their data, their rows are detached (no student id), so they can't re-link the kept card decision or identity record to them | While the student exists; detached rows 25 months, the same as the card decisions they describe |

**Legal hold.** Kept records have a `legal_hold` flag. The purge skips them, because Reg B 1002.12(b)(4) requires keeping records under investigation or enforcement until final disposition.

## What we never store
- Document images or scans.
- Nationality or country of origin on the student. The passport's issuing country exists only inside the encrypted identity record, because the identity rule requires it.
- Full birth date: only "under 21: yes or no".
- Legal name and home address: in production the partner bank or identity vendor runs the check and holds the full identity record; we keep the result, its reference and the document description.
- Card numbers.
- Passwords: only a scrypt hash with a per-login salt. One-time codes: only an HMAC.
- Personal data in the audit log, server logs, test names or AI prompts (`docs/architecture.md`, section 6).

## Delete my data
`deleteMyData` in `server/retention.ts` runs one database function, so it happens completely or not at all:
1. Closes any open secured card.
2. Keeps, with no link to the student, only what the rules above require: card decisions, the deposit pledge behind them, and the identity record if a card account was opened. Each gets its `retain_until` date.
3. Deletes everything else: profile, saved login (phone, email and password hash), other consents, Rental Passport items and shares, ratings, referrals, invite links and the record of whose invite link they used. Their concierge usage rows stay as counts with the student id removed.
4. Detaches their audit-log rows (removes the student id).
5. Writes one audit entry with counts only.

A scheduled function (`netlify/functions/purge-expired.mts`) runs daily and deletes kept records once `retain_until` has passed, unless they are on legal hold. It also deletes detached audit-log rows older than 25 months and abandoned orders (see Orders above).

## Judge questions

**Where is student data stored?** In Netlify's managed Postgres, reached only by our server. Document numbers are encrypted by the app before they are stored, and the key is not in the database.

**What happens when a student deletes their account?** One button. Everything is deleted at once, except the few records the law requires us to keep, which are detached from the student and deleted automatically when their retention period ends.

**Why do you keep anything after deletion?** Three rules. Reg B keeps a credit decision and its reasons for 25 months. Reg Z keeps evidence of compliance, here the closed card and the deposit pledge, for 2 years. The bank identity rule keeps the identity record for 5 years after an account closes. If the student never opened a card account, the identity record is deleted immediately.

**Who can see a tenant's ratings?** Tenants don't get rated. Property managers can only report objective facts, such as "lease completed" or "move-out inspection passed", and those facts sit in the student's own Rental Passport. The student sees every fact, can dispute it, and decides whom to share it with. Ratings go one way only: tenants rate property managers.

**How are passport numbers protected?** Encrypted with AES-256-GCM before storage, with a fresh IV per value, a key held outside the database, and a version tag so the key can be rotated. Screens show only the last 4 characters, and no document images are ever stored.
