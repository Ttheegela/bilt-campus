# Bilt Campus: architecture, data and privacy

Draft 2, Sat Dec 12, 7:05 PM. Owner: Tarun. This is a hackathon prototype with no real KYC vendor and no bank partner. Each section says what runs today and what production would need.

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| App | React Native with Expo (SDK 58, Expo Router, TypeScript) | Same family as Bilt's own React Native app. Runs on an iPhone in Expo Go and exports to web for Netlify. |
| API | Hono on Netlify Server (`netlify/server/index.ts`, Early Access) | One long-lived Node 24 process, so connection pools and the Bilt MCP session are reused across requests. |
| Database | Netlify Database (managed Postgres) | Migrations in `netlify/database/migrations/` run on every deploy; deploy previews get their own database branch. |
| Bilt data | Bilt Member MCP (`mcp.bilt.com`), OAuth client `hackathon-connector` | Real member data: points, rent history, credit score, card summary, offers, restaurant search and availability. |
| Payments | Bilt Checkout (staging), guest mode | Card numbers never touch our code (PCI stays with Bilt). |
| Partner billing | Whop "Campus Partner" plan + signed webhook (`whop/`, Praveer) | Businesses pay for placement; a webhook switches their deal on or off. |
| LLM | Anthropic API through Netlify AI Gateway, `claude-sonnet-5-5` at medium effort, concierge only, with read-only app tools and a capped web search | Gets tasks done for the student. The model reads and proposes; code makes every credit, limit and eligibility decision, and anything that changes data waits for the student's Confirm tap. |
| Tracing | Langfuse over OpenTelemetry (OTLP HTTP) | One trace per concierge question, including failed ones: the redacted question and answer, latency, token counts, the names (not values) of the facts the model had, and a span per Bilt read and tool call. |

### Data flow

```
iPhone (Expo Go) ──HTTPS (Tailscale)──► laptop: Hono server ──► Bilt Member MCP (live, OAuth on localhost:45454)
                                              │
Browser ──HTTPS──► Netlify CDN ──► Netlify Server (Hono) ──► Netlify Database (Postgres)
                                              │                  └── recorded Bilt data (fixtures/, scrubbed)
                                              ├──► Anthropic API (concierge: redacted question; account facts only for a signed-in student)
                                              ├──► Langfuse (traces: redacted question and answer, no account values)
                                              ├──► Bilt Checkout (server-side credentials)
                                              └──◄ Whop webhook (signature checked on the raw body)
```

Two modes:
- **Recorded** (always on Netlify): Bilt reads come from `fixtures/`, real responses recorded Dec 12 and scrubbed by hand (fake names, ids, balances, payment amounts, credit score; Bilt's private `model_guidance` removed). The public site is read only for Bilt data.
- **Live** (laptop only): `BILT_MODE=live`. The server calls the Bilt MCP with Tarun's sign-in. Each read has a 4 s timeout and falls back to the recording; answers are cached for 60 s. Measured latency is in `docs/bilt-latency.md` (median 100-870 ms per tool). The server decides live or recorded; the app has no Live switch and ships no live token. Member data needs a signed-in student either way.

Bilt is never in the path of a tap: screens render from cache or skeletons, and the LLM is only called when the student opens the concierge.

## 2. Identity

- **In production** Bilt Campus is a section of the Bilt app, so identity is the Bilt account and its existing login.
- **Demo, members:** the laptop server signs in to the Bilt Member MCP once with Tarun's Bilt account (OAuth, localhost callback only), and that one demo account's data is shown to signed-in students, labelled "Demo Bilt account". There is no per-student "Continue with Bilt" yet. Tokens stay in `.bilt/tokens.json` on the laptop (gitignored, mode 0600).
- **Demo, new students:** a server session in an httpOnly, signed (HMAC-SHA256), `SameSite=Lax` cookie that is `Secure` over HTTPS and lasts 30 days. The cookie holds only a random student id.
- **Sign-in:** a student saves a login at `/signin` and uses it to get their profile back on another device. Email and password is the real way in. Phone and a six-digit one-time code is demo-only: no SMS is sent, so the code is shown on screen and only fictional 555-0100 to 555-0199 numbers are accepted, which means it isn't authentication in this prototype. A login belongs to one student and is removed by "Delete my data". Sign-in sets one cookie, the same session cookie. Admins, who can open `/admin`, are the emails in `ADMIN_EMAILS` and sign in with the password whose hash is `ADMIN_PASSWORD_HASH` on Netlify; staff can't self-register. Migration 0007 adds `accounts`, `otp_codes`, `concierge_usage` and `sample_school_spend`.

## 3. Schema: what we store

Source of truth: `netlify/database/migrations/`.

| Table | Holds | Notes |
|---|---|---|
| `students` | first name, campus, status (`us_citizen`, `permanent_resident`, `student_visa`, `other`), `is_under_21`, status re-check date (I-20 program end) | No nationality, country of origin, birth date, address or SSN. |
| `identity_checks` | CIP description of the document relied on: type, issuing country (encrypted), document number (encrypted), expiry, method, result, verified_at, retain_until | No document images. Kept 5 years (see section 5). |
| `consents` | privacy notice, rent-reporting opt-in, deposit pledge; version, accepted_at, withdrawn_at | The pledge is the student's agreement to the security interest (Reg Z 1026.12(d)). |
| `secured_cards` | deposit, limit, status, written reasons | Reasons come from `server/card-engine.ts`. |
| `rental_passport_items` | objective facts: on-time rent month, lease completed, move-out inspection passed; dispute fields | No free-form scores. |
| `passport_shares` | per-application share token, recipient label, expiry, revoked_at | The student shares and revokes. |
| `ratings` | tenant → property manager: repairs and deposit return, as yes/no or day counts | No free text. |
| `referrals` | code, property label, status, points | Paid in Bilt points by Bilt (NY RPL 442). |
| `orders` | Bilt Checkout order reference, amount, status | No card data. |
| `partner_deal_state` | partner on/off from Whop | |
| `audit_log` | actor, action, ids and outcomes | No personal data; an API test checks this. |

### Never stored
Document images, SSNs, nationality or country of origin on the student, birth dates, home addresses, card numbers, Bilt OAuth tokens (outside the laptop), raw Bilt responses (outside the laptop), or anything the student types into the concierge.

### Shipped in migration 0002 (Praveer, database lane)
Consents and card decisions survive "delete my data" for their legal retention period (foreign keys become `ON DELETE SET NULL` with `retain_until`); disputes get an outcome (`open`, `corrected`, `confirmed`); facts a property manager reports about a tenant move into `rental_passport_items` so the tenant can see and dispute them.

## 4. Security and privacy controls

| Control | How |
|---|---|
| Encryption in transit | TLS on Netlify; Tailscale (WireGuard) plus `tailscale serve` HTTPS between phone and laptop. |
| Encryption at rest | The database provider encrypts storage (section 7). On top, document number and issuing country are encrypted in the app with AES-256-GCM, a fresh IV per value and a versioned format for key rotation (`server/crypto.ts`). The key lives only in env. |
| Least data | First name only; age as a yes/no; status, never nationality. |
| Secrets | Only in `.env` (gitignored) and Netlify environment variables. Bilt Checkout and Anthropic keys are server-side only. |
| Least data to the LLM and Langfuse | The concierge (`server/concierge.ts`) sends the model facts the code computed and the student's question after `server/redact.ts` strips emails, phone, SSN, SEVIS, document, card and account numbers (earlier chat turns too). For a signed-in student the facts include their points, Bilt Cash, credit score, on-time rent months and card decision, and the card tool adds their Bilt card balance, available credit and limit; a visitor without a session gets none of these. The model never sees names, documents, immigration status, ids, or account and card numbers; invite, share and referral links go to the screen as cards, not through the model. Names in free text are not detected; the screen asks students not to type personal details and says questions are logged without them. Langfuse gets the redacted question and answer, token counts, latency, the names (not values) of the facts, and an HMAC of the session as its id. 20 questions per student or IP per hour and 120 per server instance per hour, then a 429. |
| Live member data stays private | In live mode, real Bilt data goes only to the laptop itself or devices on the private Tailscale network (checked by socket IP from Netlify's request context). Anyone else on shared Wi-Fi gets the scrubbed recording. |
| Delete my data | `DELETE /api/me` deletes the student and everything linked. If a card account was opened, the CIP record is detached and kept until `retain_until`; otherwise it is deleted too. |
| Webhook integrity | Whop signatures (HMAC-SHA256, 5-minute window) checked on the raw body before parsing. |
| Input limits | 32 KB body limit, parameterized SQL only, allow-listed enums and lengths in the schema. |
| Headers | Hono `secureHeaders`; `Cache-Control: no-store` on every API response. |
| Audit | Every onboarding step, consent, card decision, deletion and webhook writes an audit row without personal data. |
| Public demo | Banner "eeg/hack prototype, not a Bilt product"; sample documents only, no upload field; Bilt data read only and recorded. |
| Tests | `npm test` (about 100 tests), including API tests against an in-memory Postgres with the real migrations (encryption at rest, no nationality column, delete-my-data, Reg B reasons, Reg Z under-21 rule, Whop signature, Passport share never showing status, redaction, live-data guard). CI runs them on every push. |

## 5. Frameworks

Full rule-by-rule table: [`docs/compliance-framework.md`](compliance-framework.md).

| Framework | Where it shows up |
|---|---|
| GLBA Safeguards Rule (16 CFR 314.4(c)(3)) | Encryption in transit and at rest; field-level encryption of identity data; access to secrets limited to the server. |
| Customer Identification Program (31 CFR 1020.220) | Passport + I-20 for students without an SSN. We keep the document description (type, number, place of issue, expiry, method, result) 5 years after the record is made; identifying information 5 years after the account closes. In production, name, birth date and address are collected and kept by the partner bank's CIP. |
| ECOA / Reg B (12 CFR 1002) | We ask "citizenship or immigration status", never nationality; status routes documents and is not an input to the card decision. Every decision lists its specific reasons (1002.9). Decision records are kept 25 months after the student is told the outcome (1002.12(b)(1)). |
| Reg Z (12 CFR 1026) | Deposit pledge before the deposit can secure the card (1026.12(d)); under-21 ability-to-pay or cosigner (1026.51(b)); no tangible sign-up gifts near campus (1026.57(c)). |
| FCRA (15 USC 1681) | Rent reporting is opt-in; Rental Passport items are objective, visible to the student and disputable. |
| Fair Housing Act (42 USC 3604) | The Rental Passport never shows citizenship, visa status or country. |

## 6. AI rule

Code decides; the model explains. `server/card-engine.ts` computes limit and eligibility from fixed rules and returns the reasons. The concierge may restate those reasons, suggest deals, and propose actions (a Rental Passport share link, a dispute, a housing referral) that happen only when the student taps Confirm; it never sees identity data, never calls a Bilt write tool, and cannot change a decision.

## 7. Vendors (checked Dec 12 on each vendor's own site)

| Vendor | Used for | SOC 2 Type II | ISO 27001 | Encryption | Notes |
|---|---|---|---|---|---|
| Netlify | hosting, Netlify Server, Netlify Database | Yes ([trust center](https://netlify.com/trust-center)) | Yes, plus ISO 27018 | AES-256 at rest, TLS 1.2+ ([security](https://www.netlify.com/security/)) | Netlify Database is not HIPAA-eligible by default ([billing and usage](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/)). |
| Neon | the Postgres under Netlify Database, per [Netlify's product page](https://www.netlify.com/platform/database/) | Yes ([security](https://neon.com/security)) | Yes, 27001:2022 and 27701 | AES-256 at rest, TLS 1.2+ | Not verified that Neon's certifications cover Netlify Database as a product. |
| Anthropic | concierge model | Yes ([trust center](https://trust.anthropic.com)) | Yes, 27001:2022 and ISO 42001 | AES-256-GCM at rest, TLS 1.2+ | API inputs and outputs are not used for training by default ([privacy](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training)); deleted within 30 days by default ([retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)). |
| Langfuse Cloud (US) | traces | Yes ([SOC 2](https://langfuse.com/security/soc2)) | Yes ([ISO 27001](https://langfuse.com/security/iso27001)) | AES-256 at rest, TLS 1.2 ([encryption](https://langfuse.com/security/encryption)) | BAA covers only its separate HIPAA region. We send the redacted question and answer, never account values. |
| Bilt (MCP, Checkout) | member data, payments | Not checked | Not checked | | Bilt's own systems; we only call their APIs. |

## 8. What production would need
- A KYC vendor that reads real passports and I-20s, under the partner bank's CIP and OFAC screening.
- The partner bank to open the secured card, hold the deposit and furnish rent and card data to bureaus.
- Bilt APIs that don't exist yet: onboarding without an SSN, opening a secured card, awarding points multipliers, rent-reporting opt-in, listing partner businesses, writing referrals and ratings.
- Key management in a KMS instead of an env variable; scheduled purge of records past `retain_until`.

## 9. Judge Q&A

**Where is student data stored?** Netlify Database, a managed Postgres (built on Neon), in our Netlify project. Passport and I-20 numbers and the issuing country are also encrypted by our server with AES-256-GCM before they reach the database.

**Do you store passport images?** No. We keep only the description CIP asks for: document type, number (encrypted), place of issue (encrypted), expiry, how it was checked and the result.

**Do you ask for nationality?** No. We ask "citizenship or immigration status", which Reg B allows. It picks which documents to show and never feeds the card decision.

**Is this real KYC?** No. The demo verifies sample documents (ICAO's specimen passport) with no upload field. Production would use a KYC vendor under Bilt's partner bank's CIP program.

**Who decides the credit limit, the AI?** No. `server/card-engine.ts` does, from fixed rules, and returns the reasons ("$500 limit = your $500 deposit; 8 on-time rent payments so far"). The model can only explain them.

**What does the LLM see?** The student's question, with emails, phone, document and card numbers removed first; public deal data; and, for a signed-in student, the reasons the code produced and their account facts (points, credit score, rent months, card balance and limit). Never names, documents, immigration status or account numbers. Anthropic doesn't train on API data by default and deletes it within 30 days.

**What's real Bilt data?** Points, rent payment history, credit score, card summary, offers, restaurant search and live table availability, through the Bilt Member MCP. The public site plays a scrubbed recording; the laptop demo is live.

**What's simulated?** Document checks, the secured-card deposit and limit, points multipliers at partner businesses, rent-reporting setup, ratings and the Rental Passport. Bilt's MCP has no tools for these yet; that list is our "what's missing" page.

**Can a student delete their data?** Yes, one button. Their profile, Rental Passport, shares, referrals and ratings are deleted. Records the law requires (the document check, card decisions and the deposit pledge) are detached from the profile and kept only for their retention period. The audit log keeps the timeline of actions with the student id removed, no personal data, and is purged after 25 months.

**How do you handle card numbers?** We don't. Purchases go through Bilt Checkout; our server holds only an order reference.

**Security certifications?** Netlify, Neon, Anthropic and Langfuse each publish SOC 2 Type II and ISO 27001 on their own sites (section 7). We haven't verified that Neon's certifications cover Netlify Database as a product, and we are not certified ourselves; this is a hackathon prototype.

**What happens if Bilt is slow or down?** Each live read times out after 4 seconds and the screen shows the recorded data instead, labelled "Recorded Bilt data".
