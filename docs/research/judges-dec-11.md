# Raw judge outputs, Fri Dec 11 ~9:45 PM

Same prompt for both, with the eight ideas in two different random orders and no favourite marked. Prompt: research/judges-prompt-dec-11.txt

## Antigravity CLI (agy)

*Note: All probabilities below are rough guesses based on ~40–50 competing teams and the judging criteria described.*

---

### 1. Candidate Evaluation

**Use It Before You Lose It**
* **(a) First objection:** "How is this different from Neighborhood Concierge, and Checkout can't apply Bilt Cash or points anyway?"
* **(b) Production-ready pieces:** Deterministic Python value/expiry ranker (never LLM math) over MCP points, Bilt Cash, credits, tier progress, and Rent Day offers; OAuth PKCE with 5-day refresh handling and 60 calls/min caching; explicit approval cards before MCP dining/fitness writes; Checkout session with `Idempotency-Key` + webhook confirmation; concrete MCP/Checkout gap report (no Checkout points/Bilt Cash toggle, no hotel credit toggle).
* **(c) Solo feasible:** Yes. Plays directly to Python + agent strengths.
* **(d) Guesses:** Bilt 1st: **18% (guess)** | Grand Prize: **12% (guess)**.

**Move-in Concierge with building records**
* **(a) First objection:** "Move-in concierge is our own idea starter—and why would landlords (our customers) want Bilt highlighting their heat/pest violations?"
* **(b) Production-ready pieces:** Address normalization + cached NYC records ingestion with fallbacks; deterministic mapper from violations to actual single-merchant Checkout SKUs; Checkout `Idempotency-Key` + webhook listener; MCP lease/autopay status check + approved MCP local bookings.
* **(c) Solo feasible:** Borderline (public data edge cases + Checkout + MCP in 30 hours).
* **(d) Guesses:** Bilt 1st: **9% (guess)** | Grand Prize: **8% (guess)**.

**Rent Day Brief**
* **(a) First objection:** "We send Rent Day promos already, and where does this use Bilt Checkout?"
* **(b) Production-ready pieces:** Monthly snapshot diff engine over MCP state; deterministic offer-eligibility filter; one-tap MCP write confirmation UI; token-refresh UX (handling 15-min access expiry with localhost PKCE); a non-contrived Checkout tie-in.
* **(c) Solo feasible:** Yes.
* **(d) Guesses:** Bilt 1st: **7% (guess)** | Grand Prize: **5% (guess)**.

**Card Watch**
* **(a) First objection:** "Card issuers already do anomaly alerts, and you barely touch Bilt Checkout."
* **(b) Production-ready pieces:** Deterministic duplicate/double-debit and subscription-spike detector in Python (ties to rent-day double-debit complaints); audit trail + explicit human-OK gate before MCP `freeze` call; feedback suppression state; MCP gap note (no dispute/rent-payment tools).
* **(c) Solo feasible:** Yes.
* **(d) Guesses:** Bilt 1st: **6% (guess)** | Grand Prize: **5% (guess)**.

**Building Services for condo/HOA residents**
* **(a) First objection:** "HOA marketplace is on our starter list, and this looks like a generic booking form with Checkout bolted on—why does it need Bilt Member MCP?"
* **(b) Production-ready pieces:** Resident verification via MCP lease/mortgage reads; slot concurrency locking (preventing double-booked elevators); Checkout `Idempotency-Key` + webhook-driven fulfillment status; property-manager view + MCP gap report (no HOA/building-ops endpoints).
* **(c) Solo feasible:** Borderline (two-sided resident + ops state in 30 hours).
* **(d) Guesses:** Bilt 1st: **5% (guess)** | Grand Prize: **4% (guess)**.

**Standing Dinner**
* **(a) First objection:** "Neighborhood Concierge already books dining, and this doesn't use Bilt Checkout."
* **(b) Production-ready pieces:** Concurrency-safe voting/locking state; MCP availability polling throttled under 60 calls/min; explicit host approval before MCP reservation write; Checkout split/deposit flow (awkward in guest mode).
* **(c) Solo feasible:** Borderline (multi-user realtime page + MCP + Checkout solo).
* **(d) Guesses:** Bilt 1st: **3% (guess)** | Grand Prize: **4% (guess)**.

**Kitchen Cart**
* **(a) First objection:** "This is literally our example prompt ('stock my kitchen under $300')—just a thin LLM wrapper over one catalog."
* **(b) Production-ready pieces:** Deterministic constraint/knapsack optimizer over real catalog SKUs; `Idempotency-Key` + webhook-verified Checkout; meaningful MCP personalization beyond reading apartment city; documented Checkout gap (no Bilt Cash/points).
* **(c) Solo feasible:** Yes.
* **(d) Guesses:** Bilt 1st: **3% (guess)** | Grand Prize: **2% (guess)**.

**Open or Not**
* **(a) First objection:** "Doesn't use Bilt Member MCP or Bilt Checkout—ineligible for the Bilt track."
* **(b) Production-ready pieces:** Multi-source entity resolution + confidence scoring across websites, Google, Yelp, and delivery apps; structured diff/remediation queue (fits Neighborhood OS thesis, but unintegrated).
* **(c) Solo feasible:** No (fragile scraping across 4+ platforms in 30 hours, and misses required integrations).
* **(d) Guesses:** Bilt 1st: **0% (guess)** | Grand Prize: **2% (guess)**.

---

### 2. Rankings & Crowding

* **Bilt Track Ranking:** (1) Use It Before You Lose It, (2) Move-in Concierge with building records, (3) Rent Day Brief, (4) Card Watch, (5) Building Services, (6) Kitchen Cart / Standing Dinner (tie), (8) Open or Not.
* **Grand Prize Ranking:** (1) Use It Before You Lose It, (2) Move-in Concierge with building records, (3) Rent Day Brief / Card Watch (tie), (5) Building Services / Standing Dinner (tie), (7) Kitchen Cart / Open or Not (tie).
* **Likely crowded (copied from Bilt's idea starters):** Kitchen Cart ("stock my kitchen under $300"), Move-in Concierge, Building Services (HOA/condo marketplace), and Standing Dinner (dining night-out planner).

---

### 3. Summary Table

| Candidate | P(Bilt 1st) (guess) | P(Grand Prize) (guess) | Solo feasible | One-line reason |
| :--- | :---: | :---: | :---: | :--- |
| **Use It Before You Lose It** | 18% | 12% | Yes | Directly solves 2026 Bilt 2.0 credit/Bilt Cash confusion; uses MCP reads/writes + Checkout cleanly. |
| **Move-in Concierge** | 9% | 8% | Borderline | Memorable NYC data hook, but crowded idea starter and flags violations landlords dislike. |
| **Rent Day Brief** | 7% | 5% | Yes | Strong retention hook (best merged into *Use It Before You Lose It*), weak standalone Checkout fit. |
| **Card Watch** | 6% | 5% | Yes | Hits real double-debit pain using MCP reads + freeze write, but lacks a natural Checkout flow. |
| **Building Services** | 5% | 4% | Borderline | Fits HOA growth line and Checkout, yet MCP usage feels bolted on and starter is crowded. |
| **Standing Dinner** | 3% | 4% | Borderline | Overlaps existing Neighborhood Concierge, crowded dining starter, weak Checkout need. |
| **Kitchen Cart** | 3% | 2% | Yes | Verbatim idea starter; hard to stand out against 5+ teams building the same cart wrapper. |
| **Open or Not** | 0% | 2% | No | Fails Bilt track brief (no MCP or Checkout) and scraping 4+ sources solo is brittle. |

## Codex CLI

All probabilities below are **guesses**, conditional on solid execution and roughly 40–50 teams.

Baseline for any credible Bilt build: OAuth PKCE/token handling, explicit confirmation before every MCP write, an audit trail, and Checkout idempotency plus webhook/session reconciliation.

1. **Building Services** — Objection: “Checkout is easy; how do you actually fulfill a building service?” Production needs resident/property verification, slot inventory/conflict handling, vendor dispatch/status, refunds, and webhook-driven order state. **Borderline.** 7% Bilt / 3% Grand.

2. **Standing Dinner** — Objection: “Neighborhood Concierge already books; why is social voting strategically important?” Production needs invitation/consent flows, real-time vote state, reservation race/error handling, and a clear group owner for changes/cancellation. **Borderline.** 9% / 4%.

3. **Use It Before You Lose It** — Objection: “Can you truly verify and help redeem these benefits, rather than inventing value?” Production needs source-backed eligibility/expiry logic, deterministic ranking with explanations, graceful handling of merchant-credit failures, approval/audit flows, and a scheduled Rent Day brief. Keep it to 2–3 benefit types. **Borderline.** 17% / 8%.

4. **Card Watch** — Objection: “This is not fraud prevention or a dispute system; freezing is only mitigation.” Production needs transaction normalization, duplicate/recurring-merchant heuristics, evidence-backed explanations, user feedback/thresholds, consented card-lock flow, and escalation to human support/disputes. **Yes.** 15% / 7%.

5. **Kitchen Cart** — Objection: “This is an official starter, and Checkout is a guest-mode single merchant with no Bilt rewards applied.” Production needs catalog/price/inventory freshness, a transparent budget constraint solver, substitutions, and reliable checkout-session recovery. **Yes.** 8% / 3%.

6. **Open or Not** — Objection: “It does not use the required MCP or Checkout, so why is it a Bilt-track entry?” Production would require source provenance, conflict resolution, merchant approval, and monitoring—but it is still misaligned. **Yes technically; no as a convincing Bilt submission.** 0% / 1%.

7. **Rent Day Brief** — Objection: “This is a summary notification, not a meaningful new Bilt workflow.” Production needs a fresh monthly data snapshot, benefit-eligibility explanations, scheduling/time-zone reliability, and actionable reservation/class flows with consent. **Yes.** 12% / 5%.

8. **Move-in Concierge with building records** — Objection: “Public-record matches can be stale or wrong, and the recommendations could be unsafe or opportunistic.” Production needs address/entity matching, source dates and uncertainty display, safe recommendation policy, merchant fulfillment, and Checkout reconciliation. **Borderline.** 6% / 3%.

Ranked for Bilt Track: **Use It Before You Lose It**, **Card Watch**, **Rent Day Brief**, **Standing Dinner**, **Kitchen Cart**, **Building Services**, **Move-in Concierge**, **Open or Not**.

Grand Prize ranking is similar: **Use It**, **Card Watch**, **Rent Day Brief**, **Standing Dinner**, **Move-in**, **Kitchen Cart**, **Building Services**, **Open or Not**.

Likely crowded: Kitchen Cart and Move-in Concierge are explicit idea starters; Standing Dinner closely resembles the dining-planner starter and existing Concierge. Rent Day Brief may also attract teams because it is simple and visibly Bilt-native.

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
|---|---:|---:|---|---|
| Use It Before You Lose It | 17% | 8% | Borderline | Strong pain point; must avoid false benefit claims |
| Card Watch | 15% | 7% | Yes | Concrete MCP value with credible safety framing |
| Rent Day Brief | 12% | 5% | Yes | Highly Bilt-native, but risks feeling incremental |
| Standing Dinner | 9% | 4% | Borderline | Nice social layer, weak differentiation from Concierge |
| Kitchen Cart | 8% | 3% | Yes | Easy end-to-end, but crowded and constrained |
| Building Services | 7% | 3% | Borderline | B2B-aligned, yet fulfillment complexity is exposed |
| Move-in Concierge | 6% | 3% | Borderline | Good narrative, but data quality/safety risk |
| Open or Not | 0% | 1% | Yes* | Does not meet the Bilt-track requirement |

# Round 2: student idea added (Fri ~10:10 PM)

Prompt: research/judges-prompt-dec-11-round2.txt (Codex order; Antigravity got another order).

## Antigravity CLI (agy)

### 1. Candidate Evaluation (Skeptical Judge View)

**Use It Before You Lose It**
- **(a) CTO's first objection:** "Neighborhood Concierge already books dining and fitness. And since Bilt Checkout is guest-only (no points/Bilt Cash) and listed restaurants have failed to honor dining credits in 2026, how does this prevent another failed redemption?"
- **(b) Production-ready look:** Separate deterministic Python ranking (value × expiry urgency × transfer/tier impact) from LLM narration. Implement full OAuth PKCE with token refresh, rate-limit backoff (60/min), explicit per-write approval UI, and idempotent Checkout webhooks—plus a concrete MCP/Checkout gap note (no credit-redemption status, no point transfers, no Bilt Cash in Checkout).
- **(c) Solo feasible (~30h):** **Yes.**
- **(d) Win probabilities (guesses):** Bilt 1st: **~20% (guess)**; Grand Prize: **~12% (guess)**.

**Rent Day Brief**
- **(a) CTO's first objection:** "Rent Day is once a month. Why is this a new product rather than a scheduled prompt inside Neighborhood Concierge—and why is Bilt Checkout even here?"
- **(b) Production-ready look:** Deterministic state diffing across rent, card due date, Bilt Cash, and Rent Day offers (zero hallucinated numbers), one-tap MCP dining/fitness actions with confirmation, and a genuine Checkout tie-in (e.g., a Rent Day merchant offer) rather than a forced add-on.
- **(c) Solo feasible (~30h):** **Yes.**
- **(d) Win probabilities (guesses):** Bilt 1st: **~10% (guess)**; Grand Prize: **~4% (guess)**.

**Move-in Concierge with building records**
- **(a) CTO's first objection:** "'Move-in concierge' is literally our own idea starter—several teams will build it. Checkout only supports one merchant in guest mode, so how is a multi-item bundle realistic without mocking a marketplace?"
- **(b) Production-ready look:** Graceful handling of messy address lookups (showing real source records, no invented violations), clean single-merchant Checkout flow with `Idempotency-Key` and webhook verification, and live MCP lease/autopay status checks plus local dining/fitness bookings.
- **(c) Solo feasible (~30h):** **Yes** (tight, given data ingestion + OAuth + Checkout).
- **(d) Win probabilities (guesses):** Bilt 1st: **~9% (guess)**; Grand Prize: **~6% (guess)**.

**Card Watch**
- **(a) CTO's first objection:** "Our partner bank already runs fraud detection. Freezing a card on a false positive creates support tickets when members already complain about chatbot-only support—and where is Bilt Checkout?"
- **(b) Production-ready look:** Transparent, rule-based anomaly/subscription/rent-day double-debit flagging with confidence reasons, strict confirm-before-freeze/unfreeze via MCP, and honest reporting of missing MCP tools (no dispute filing, no autopay edits).
- **(c) Solo feasible (~30h):** **Borderline** (MCP read + freeze is easy; fitting Bilt Checkout naturally is not, and live accounts may lack anomalies).
- **(d) Win probabilities (guesses):** Bilt 1st: **~6% (guess)**; Grand Prize: **~3% (guess)**.

**Bilt Student (international students)**
- **(a) CTO's first objection:** "We already offer free Credit Boost rent reporting, and our partner bank handles card underwriting and KYC. Since MCP has no card-application, housing-search, or credit-reporting tools, almost your entire pitch is mocked."
- **(b) Production-ready look:** Don't fake bank underwriting or credit bureaus. Ship only what authenticates against real Bilt MCP state and Checkout, clearly labeling partner-bank and onboarding APIs as missing platform capabilities.
- **(c) Solo feasible (~30h):** **No** (as pitched).
- **(d) Win probabilities (guesses):** Bilt 1st: **~3% (guess)**; Grand Prize: **~2% (guess)**.

---

### 2. Deep Dive: Bilt Student

- **Runs end-to-end:** Only reading an *already-created* member's rent history, autopay status, points, and local offers via MCP; booking nearby dining/fitness via MCP writes; and checking out a single-merchant student bundle/pass in guest mode via Bilt Checkout.
- **Must be mocked:**
  - *Part (1):* Pre-arrival account creation, student housing search, Credit Boost enrollment/bureau reporting, and post-SSN card limit increases (no MCP onboarding, housing, credit-reporting, or underwriting APIs).
  - *Part (2):* Passport/I-20 KYC and low-limit card issuance (controlled by the partner bank; zero MCP support).
  - *Part (3):* Student verification and a multi-merchant UNiDAYS-style discount catalog (Checkout is pinned to one merchant, guest mode only).
- **Strongest ~30-hour solo slice:** An authenticated **"Student Arrival & Credit-Readiness Companion"** that reads MCP rent/autopay/lease history to track rent-reporting readiness (explicitly noting missing Credit Boost status and card-application tools as bonus MCP feedback), pairs it with one single-merchant "Apartment Starter Pack" in Bilt Checkout, and books first-week local fitness/dining via MCP. Even then, it relies heavily on framing around missing APIs.

---

### 3. Expected Ranking

- **Bilt Track ($1,500):** 1. *Use It Before You Lose It* > 2. *Rent Day Brief* > 3. *Move-in Concierge* > 4. *Card Watch* > 5. *Bilt Student*. (*Use It Before You Lose It* directly attacks 2026 credit breakage and Bilt 2.0 confusion while exercising MCP reads, writes, and Checkout end-to-end.)
- **Grand Prize ($3,500):** 1. *Use It Before You Lose It* > 2. *Move-in Concierge* > 3. *Rent Day Brief* > 4. *Card Watch* > 5. *Bilt Student*. (*Move-in Concierge* edges *Rent Day Brief* with guest judges on a 3-minute video because NYC building records + Checkout tell a vivid consumer story, despite being an idea starter.)

---

### 4. Summary Table

| candidate | P(Bilt 1st) | P(Grand Prize) | solo feasible | one-line reason |
| --- | --- | --- | --- | --- |
| Use It Before You Lose It | ~20% (guess) | ~12% (guess) | Yes | Best fit for 2026 Bilt 2.0/credit pain; full E2E MCP + Checkout loop. |
| Rent Day Brief | ~10% (guess) | ~4% (guess) | Yes | Clean MCP execution on core retention, but thin standalone product and weak Checkout fit. |
| Move-in Concierge with building records | ~9% (guess) | ~6% (guess) | Yes | Strong E2E demo and guest-judge appeal, penalized for being a crowded idea starter. |
| Card Watch | ~6% (guess) | ~3% (guess) | Borderline | Hits real double-debit pain, but overlaps partner-bank fraud ops and misses Checkout. |
| Bilt Student | ~3% (guess) | ~2% (guess) | No | Core underwriting, KYC, housing, and credit-reporting mechanics must be mocked. |

## Codex CLI

All probabilities below are **guesses**, conditional on solid execution, a strong video, and 40–50 competing teams.

1. **Use It Before You Lose It**
   - CTO’s first objection: “Is this just another generic concierge?” Bilt already has a concierge beta; value ranking must be genuinely personalized and reliable.
   - Production-ready bar: Explainable ranking with source data, expiry/eligibility evidence, a clear action preview, explicit confirmation before every booking, and checkout webhook/session handling. Do not imply Checkout applies Bilt Cash or points—it cannot.
   - Solo in ~30 hours: **Yes**, if limited to a small number of concrete recommendations and real MCP reservation/fitness writes.
   - Guess: **22% Bilt 1st; 11% Grand Prize.**

2. **Move-in Concierge with building records**
   - CTO’s first objection: Building complaints are noisy, may be stale, and “buy a space heater” based on them creates safety, trust, and liability concerns. It also risks feeling like generic commerce bolted onto Bilt.
   - Production-ready bar: Verified record provenance, dates, address matching, cautious language, no unsafe recommendations, and a strong property-manager/member value proposition. Real checkout confirmation is required.
   - Solo in ~30 hours: **No** using only the described MCP and Checkout. No city-record or building-data integration was provided; real records would need another source.
   - Guess: **7% Bilt 1st; 5% Grand Prize.**

3. **Rent Day Brief**
   - CTO’s first objection: “Why is this a product rather than a prettier summary of things we already surface?” It also overlaps Bilt’s existing concierge and Rent Day experience.
   - Production-ready bar: A brief that makes materially correct, personalized choices; specific follow-through actions; and an honest handling of monthly reauthorization. A five-day refresh token means a monthly autonomous brief needs a reconnect/consent design.
   - Solo in ~30 hours: **Yes.** An on-demand or simulated Rent Day brief plus live MCP-backed actions is credible.
   - Guess: **12% Bilt 1st; 7% Grand Prize.**

4. **Card Watch**
   - CTO’s first objection: Card anomaly detection is high-stakes. False fraud claims, vague AI explanations, and no dispute workflow could make it less useful than the issuer’s existing systems.
   - Production-ready bar: Conservative, explainable rules; “needs review” rather than unsupported fraud verdicts; transaction-level evidence; explicit lock preview/confirmation; and clean security handling for card data.
   - Solo in ~30 hours: **Yes.** Read transactions/statements, flag simple transparent patterns, then demonstrate MCP card freeze after approval.
   - Guess: **16% Bilt 1st; 10% Grand Prize.**

5. **Bilt Student**
   - CTO’s first objection: It proposes regulated lending, KYC, underwriting, credit reporting, housing search, and discount partnerships without the necessary systems. Some claims could be misleading.
   - Production-ready bar: Narrow the claim sharply and show real partner/compliance pathways rather than inventing a new card product.
   - Solo in ~30 hours: **No** as described.
   - Guess: **1% Bilt 1st; 1% Grand Prize.**

### Bilt Student: what actually works

| Part | Tool-supported end to end? | Reality |
|---|---:|---|
| 1. Pre-arrival account, housing search, rent-to-credit, later higher-limit card | **No** | MCP has no account creation, housing search, Credit Boost enrollment/status, card application, or limit-change tools. Existing Credit Boost makes rent reporting plausible context, but not buildable through these tools. |
| 2. Immediate low-limit international-student card | **No** | Would require issuer, underwriting, KYC, compliance, and card-issuance integrations absent from MCP/Checkout. |
| 3. Student discount section | **Mostly no** | Checkout can process a staged purchase, but there is no student verification, discount catalog, merchant offer data, or entitlement system. |

The strongest honest Sunday slice is a **Student Financial Readiness Navigator for an already signed-in Bilt member**: read their lease/rent/card data, explain existing Bilt benefits and Credit Boost as product context, and offer a real booked fitness/dining action or staged Checkout purchase. Label card approval, credit reporting enrollment, housing search, and student-discount eligibility as future integrations—not working features. This is still weaker than the other candidates because its core promise cannot be demonstrated.

### Ranking

**Bilt track:**  
1. Use It Before You Lose It  
2. Card Watch  
3. Rent Day Brief  
4. Move-in Concierge  
5. Bilt Student  

**Grand Prize:**  
1. Use It Before You Lose It  
2. Card Watch  
3. Rent Day Brief  
4. Move-in Concierge  
5. Bilt Student  

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
|---|---:|---:|---|---|
| Use It Before You Lose It | 22% | 11% | Yes | Directly addresses confusing, underused member value with real actions. |
| Card Watch | 16% | 10% | Yes | Strong live MCP demo, but financial-risk bar is high. |
| Rent Day Brief | 12% | 7% | Yes | Highly feasible but risks seeming redundant. |
| Move-in Concierge | 7% | 5% | No | Attractive narrative, but essential building data is missing and recommendations are risky. |
| Bilt Student | 1% | 1% | No | Core product depends on unavailable, regulated integrations. |

# Round 3: Bilt Arrival (student idea with Zolve model, market and risk data) vs Before It's Gone vs Card Watch (Fri ~10:45 PM)

Prompt: research/judges-prompt-dec-11-round3.txt (Codex order; Antigravity got another order).

## Antigravity CLI (agy)

### 1. Candidate Evaluation

#### Card Watch
* **(a) CTO’s first objection:** “Where is Bilt Checkout, and why is this a new Bilt product?” The brief requires *both* live MCP and Checkout. Fraud/duplicate alerts and card locking are table-stakes banking features likely owned by the partner issuer, and rent-day double debits are payment-rail issues that freezing a credit card does not fix.
* **(b) End-to-end vs. mocked:** MCP transaction/statement reads and `freeze/unfreeze Bilt Card` writes (with confirmation) run live. However, Checkout is unused (or artificially bolted on), and anomaly quality depends entirely on whatever history exists in the demo Bilt account unless synthetic alerts are overlaid.
* **(c) Solo feasible (~30 hrs):** **Yes.** Clean Python/LLM pipeline over MCP reads plus a confirmation modal.
* **(d) Win probabilities (guesses, ~40–50 teams):** Bilt 1st: **3%–5% (guess)**; Grand Prize: **2%–4% (guess)**. Missing natural Checkout integration and weak product novelty cap its ceiling.

#### Bilt Arrival (International Students)
* **(a) CTO’s first objection:** “Your core underwriting and onboarding wedge is mocked, and our partner bank—not Bilt—issues cards.” Guest-mode Checkout is pinned to one merchant (not ACC multi-property leases), MCP has no rent-payment, Credit Boost, or card-application tools, and pre-arrival students lack a Bilt account for OAuth PKCE. A hard-coded rules table cannot replace bank underwriting or KYC/I-20 verification.
* **(b) End-to-end vs. mocked:** *Real:* A staging Checkout deposit payment (single test merchant, guest mode) plus a post-arrival MCP read (rent history, points, offers) and MCP write (dinner/fitness booking) on an *existing* Bilt account. *Mocked:* I-20/foreign-credit verification, pre-arrival-to-MCP account linking, partner-bank starter-limit decisioning, and Credit Boost enrollment status.
* **(c) Solo feasible (~30 hrs):** **Borderline.** Two separate flows (pre-arrival Checkout + limit engine, post-arrival MCP concierge) plus a market/unit-economics deck risk feeling fragmented when built solo in 30 hours.
* **(d) Win probabilities (guesses, ~40–50 teams):** Bilt 1st: **8%–12% (guess)**; Grand Prize: **10%–15% (guess)**. Strong growth-line narrative and high Stern/guest-judge appeal, tempered by Bilt’s skepticism over how much is simulated.

#### Use It Before You Lose It
* **(a) CTO’s first objection:** “How is this meaningfully beyond Neighborhood Concierge, and isn’t Checkout tacked on?” Since Bilt already launched Neighborhood Concierge (Feb 2026) and Neighborhood OS (Nov 2026), the CTO will scrutinize whether this is just a prompt wrapper—especially because guest-mode Checkout cannot apply Bilt Cash or points, and MCP bookings don’t verify whether a restaurant actually honors the dining credit at the POS.
* **(b) End-to-end vs. mocked:** *Real:* Broadest live MCP read coverage (Bilt Cash, credits, Rent Day offers, tier progress, transfer bonuses), deterministic Python ranking, live MCP writes (dining reservation, fitness class after approval), and a live Checkout add-on session/webhook. *Mocked:* Automated monthly Rent Day push scheduling (unless triggered manually in demo) and POS credit-redemption verification.
* **(c) Solo feasible (~30 hrs):** **Yes.** Deterministic ranking in Python + MCP orchestration + one Checkout flow fits a solo data-science/LLM builder and leaves time for UI polish.
* **(d) Win probabilities (guesses, ~40–50 teams):** Bilt 1st: **12%–18% (guess)**; Grand Prize: **8%–13% (guess)**. Directly targets 2026 Bilt 2.0/credit-breakage complaints while maximizing real end-to-end execution.

---

### 2. Impact of "Bilt Arrival" Market & Risk Evidence on the CTO

* **(1) Ties to a real Bilt member problem — Helps modestly.** ACC’s 70,000+ Bilt members and Zolve’s traction (750k customers, $25M net revenue, $251M raised) prove real student-housing overlap and credit demand. However, the 17.7% drop in new international enrollment weakens urgency, and Bilt’s existing Credit Boost already covers post-arrival rent reporting.
* **(2) How much works end to end — Does not help.** Market numbers and credit papers cannot compensate for mocked I-20 verification, missing pre-arrival OAuth/account creation, or a simulated bank limit engine.
* **(3) Would Bilt build it for real — Mixed.** TransUnion delinquency evidence and the Amex/Nova Credit claim give the CTO commercial justification—and make the "missing APIs" list sharper for bonus points—but skeptics will note Amex/Nova is a partner claim, zero public default data exists for SSN-less students, and partner-bank compliance remains unresolved.

---

### 3. Summary Comparison

| Candidate | P(Bilt 1st) *(guess)* | P(Grand Prize) *(guess)* | Solo feasible | One-line reason |
| :--- | :--- | :--- | :--- | :--- |
| **Card Watch** | 3%–5% | 2%–4% | Yes | Generic bank utility; Checkout is forced or absent and rent double-debits aren't solved. |
| **Bilt Arrival** | 8%–12% | 10%–15% | Borderline | Best pitch story for Stern judges, but core onboarding/underwriting is mocked and risky to build solo. |
| **Use It Before You Lose It** | 12%–18% | 8%–13% | Yes | Highest real end-to-end MCP+Checkout execution aimed squarely at 2026 Bilt 2.0 confusion. |

## Codex CLI

All probabilities below are guesses, assuming solid execution and 40–50 teams.

| Candidate | CTO’s likely first objection | What truly runs vs. mocked | Solo in ~30 hrs? |
|---|---|---|---|
| Use It Before You Lose It | “Neighborhood Concierge already handles reservations/fitness—what is uniquely valuable here, and can you prove a credit actually works at the venue?” | Real: read balances, credits, offers, tier/earning data, transfer bonuses; create dining reservations and fitness bookings after approval; hosted Checkout payment. Mocked/limited: reliable merchant-level credit redemption and applying points/Bilt Cash in Checkout—Checkout is guest-only and does neither. | Yes |
| Card Watch | “This is a generic card-monitoring feature; why is Bilt uniquely positioned, and where is Checkout?” | Real: read transactions/statements/spend data and freeze/unfreeze the card after approval. Mocked: fraud determination, merchant disputes/chargebacks, subscription cancellation, and any actual resolution workflow. It also does not naturally use Checkout, which weakens fit to the brief. | Yes |
| Bilt Arrival | “You are proposing underwriting and a card product without the bank, pre-SSN onboarding, verification, or real credit decisioning APIs—and Bilt already offers rent reporting.” | Real: staging Checkout deposit/first-month payment; post-arrival MCP read of rent/points/offers; dining or fitness booking after approval. Mocked: issuance, pre-qualification, underwriting inputs/verification, limit changes, Credit Boost status, and any linkage between guest Checkout and a future Bilt member/card account. | Borderline |

My probability guesses:

- Use It Before You Lose It: **14% Bilt 1st; 10% Grand Prize.** Best direct fit to the required MCP + Checkout combination and can look polished, but it must sharply distinguish itself from Concierge and acknowledge Checkout’s rewards limitations.
- Card Watch: **6% Bilt 1st; 5% Grand Prize.** It has a clean, credible end-to-end “detect → explain → lock” story, but misses Checkout and may feel like a standard issuer feature rather than a Bilt growth product.
- Bilt Arrival: **9% Bilt 1st; 12% Grand Prize.** It has the strongest strategic narrative and could appeal to generalist Grand Prize judges, but a Bilt CTO may penalize the large mocked underwriting/product surface and regulatory-bank dependency.

The market and risk evidence changes Bilt Arrival’s score unevenly:

1. **Real member problem: materially helps.** International students face a real arrival, housing, and US-credit transition problem. ACC scale and international-student market size support that this is not a contrived niche. The enrollment decline is a caution: it weakens a “rapidly growing TAM” pitch, but not the existence of the problem.

2. **End-to-end functionality: does not help.** Market statistics, Zolve funding/revenue, and delinquency evidence do not make pre-qualification, identity verification, underwriting, card issuance, or limit management real. The demo must be candid that the decision service is a prototype recommendation to Bilt’s issuing-bank partner.

3. **Would Bilt build it for real: helps somewhat, but creates a harder objection.** The evidence supports a plausible student-housing acquisition funnel, especially given ACC. The risk evidence can support investigating a controlled starter-limit program. But it is not sufficient credit-risk validation: the cited immigrant and Nova evidence is not public default performance for the exact target population, and no public student-without-SSN default data exists. Existing Credit Boost also means “build credit through rent” is not novel; the differentiated claim must be the pre-arrival-to-first-90-days journey.

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
|---|---:|---:|---|---|
| Use It Before You Lose It | 14% | 10% | Yes | Strongest compliant MCP + Checkout slice, if differentiated from Concierge. |
| Card Watch | 6% | 5% | Yes | Credible safety workflow, but generic and weak on Checkout. |
| Bilt Arrival | 9% | 12% | Borderline | Strong strategic story, but too much depends on unavailable bank and onboarding APIs. |

# Round 4: Bilt Student (all students) vs Before It's Gone vs Bilt Arrival (Fri ~10:55 PM)

Prompt: research/judges-prompt-dec-11-round4.txt (Codex order; Antigravity got another order).

## Antigravity CLI (agy)

### 1. Candidate Evaluation (Skeptical Judge Panel)

*Note: All probabilities, feasibility ratings, and predicted judge reactions below are guesses based strictly on the provided details.*

#### **Bilt Student**
- **(a) CTO's likely first objection:** Card underwriting, partner-bank compliance, and pre-SSN onboarding can't be validated in a weekend app—and Bilt already houses 70,000+ ACC students and offers Credit Boost. Once you strip out the simulated bank request, the live MCP slice (reads + dining/fitness writes) looks close to Neighborhood Concierge.
- **(b) End-to-end vs. mocked:**
  - *Real (MCP/Checkout):* Member OAuth sign-in (`localhost` redirect); reading real rent, autopay, points earning, bookings, and credits; booking campus dining or a fitness class; paying a single-merchant guest deposit/deal on staging Checkout.
  - *Mocked:* The "Bilt standing" pre-qualification engine (local rules, no partner bank call or card issued), SSN/I-20/passport verification, Credit Boost status check, and pre-SSN account creation (MCP requires an existing Bilt account).
- **(c) Solo feasible (~30h):** **Borderline (guess).** Wiring OAuth PKCE, Checkout session reads/webhooks, two eligibility lanes, and a production-grade UI solo leaves little margin for integration bugs.
- **(d) Win probabilities (guess, 40–50 teams):** **P(Bilt 1st): 10–15%** | **P(Grand Prize): 8–12%**. Strong growth-line narrative, but the core credit-line feature is simulated.

#### **Use It Before You Lose It**
- **(a) CTO's likely first objection:** "Isn't this a ranking wrapper on top of Neighborhood Concierge?" Also, booking via MCP doesn't solve restaurants failing to honor dining credits IRL, and Checkout's single-merchant guest mode cannot apply points or Bilt Cash to add-ons. (Live judging also depends on the demo account actually holding expiring credits/offers.)
- **(b) End-to-end vs. mocked:**
  - *Real (MCP/Checkout):* Almost the whole loop—reading Bilt Cash, dining/fitness/travel/rent credits, Rent Day offers, tier progress, and transfer bonuses; ranking in Python; generating a weekly plan; executing real MCP dining/fitness bookings after one-tap approval; and running a paid add-on through staging Checkout.
  - *Mocked:* Automated monthly Rent Day return trigger (unless simulated in demo) and multi-merchant or points-applied Checkout add-ons.
- **(c) Solo feasible (~30h):** **Yes (guess).** Focused scope fits Python + LLM strengths and leaves time to make the UI look production-ready (and potentially enter Best UI/UX or Netlify).
- **(d) Win probabilities (guess, 40–50 teams):** **P(Bilt 1st): 18–25%** | **P(Grand Prize): 12–18%**. Directly targets documented 2026 Bilt 2.0 confusion and unused-credit complaints with maximum real end-to-end execution.

#### **Bilt Arrival**
- **(a) CTO's likely first objection:** Targeting a shrinking inflow (~228,000 new international enrollees, down ~17.7%) with a pre-arrival, pre-SSN card-limit flow pushes Bilt into partner-bank underwriting and foreign-credit/KYC verification that neither Bilt nor the MCP supports today.
- **(b) End-to-end vs. mocked:**
  - *Real (MCP/Checkout):* Pre-arrival deposit/first month on staging Checkout (pinned to one merchant, guest mode) and post-arrival MCP reads (rent, points, offers) plus one dining/fitness write.
  - *Mocked:* Pre-SSN account creation/onboarding, I-20 and foreign-credit verification, starter-limit decision service (no card issued), and Credit Boost reporting status.
- **(c) Solo feasible (~30h):** **Borderline (guess).** Making two separate journeys (pre-arrival Checkout + underwriting rules, then post-arrival MCP dashboard) look production-ready in ~30 hours solo is tight.
- **(d) Win probabilities (guess, 40–50 teams):** **P(Bilt 1st): 8–12%** | **P(Grand Prize): 10–14%**. Weakest live MCP depth for Bilt's CTO, though Zolve-style unit economics may appeal more to NYU Stern entrepreneurship judges.

---

### 2. Does the Market & Risk Evidence Change the CTO's Score?

- **(1) Ties to a real Bilt member problem — Helps moderately:** CFPB data (~80% credit-visible before age 25), ~19.4M US students, ACC's 70,000+ Bilt members, and Zolve's ~750,000 customers validate a real thin-file/housing intersection. However, the ~17.7% drop in new international enrollments weakens *Bilt Arrival*'s urgency compared to *Bilt Student*'s broader base.
- **(2) Works end to end — Does not help:** Market sizing and delinquency papers cannot make a mocked underwriting engine or missing pre-SSN onboarding run end to end; citing partner-bank limits/APRs underscores how much is simulated.
- **(3) Whether Bilt would build it for real — Mixed help:** Zolve ($25M net revenue, $251M raised) shows commercial demand, and TransUnion/Amex-Nova stats (79% lower delinquency, a partner claim) suggest newcomer risk can perform well. Still, *no public default data exists for students without an SSN*, and Bilt relies on a partner bank for card issuance. Where this evidence helps most is the **bonus** ("missing from MCP/Checkout"), grounding concrete asks for pre-SSN onboarding, Credit Boost status, and card pre-qualification APIs.

---

### 3. Summary Table *(Probabilities and feasibility are guesses)*

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
| :--- | :--- | :--- | :--- | :--- |
| **Bilt Student** | 10–15% | 8–12% | Borderline | Credible growth wedge, but core credit-limit engine is mocked and two-lane scope is tight. |
| **Use It Before You Lose It** | 18–25% | 12–18% | Yes | Most end-to-end MCP/Checkout slice solving real 2026 credit/Bilt 2.0 pain, though near Neighborhood Concierge. |
| **Bilt Arrival** | 8–12% | 10–14% | Borderline | Strong Stern-friendly business pitch, but mostly mocked underwriting on a shrinking -17.7% inflow. |

## Codex CLI

All probabilities below are guesses, assuming solid execution, a clear demo, and 40–50 competing teams.

| Candidate | CTO’s likely first objection | What truly runs vs. mocked | Solo in ~30 hrs? |
|---|---|---|---|
| Bilt Arrival | “You are proposing bank underwriting, pre-SSN onboarding, and a housing-payment product without the necessary bank, identity, or credit APIs.” | Real: staged hosted Checkout payment flow; post-arrival MCP reads; dining/fitness booking after confirmation. Mocked: actual card issuance, underwriting, account creation, Credit Boost status, student verification, and limit increases. A Checkout payment is not necessarily a real property-deposit integration merely because the UI names a Bilt partner building. | Borderline |
| Bilt Student | “This is broad, regulated, and mostly a credit-product pitch rather than a working Bilt feature.” | Real: MCP-based member-data read, dining/fitness booking, staged Checkout. Mocked: pre-qualification, bureau/SSN/passport/I-20 checks, Credit Boost verification, and a bank-issued starter line. | Borderline |
| Use It Before You Lose It | “Neighborhood Concierge already books reservations and fitness; what is genuinely new and reliable here?” | Real: read balances, credits, offers, tier/earning signals, transfer bonuses; create dining/fitness bookings with approval. Mocked or limited: knowing whether a restaurant will honor a credit, applying credits at payment, rent-payment actions, point transfers, travel booking/redemption, and any Checkout-linked Bilt rewards. Checkout is guest-mode and does not apply Bilt Cash or points. | Yes |

My estimated odds:

- Bilt Arrival: **12% Bilt 1st**, **6% Grand Prize**
- Bilt Student: **10% Bilt 1st**, **6% Grand Prize**
- Use It Before You Lose It: **22% Bilt 1st**, **12% Grand Prize**

These are not additive predictions; another team can be more compelling, and Grand Prize has different formal judges.

The market and risk evidence helps the student concepts, but only selectively.

For judging point 1, “real Bilt member problem,” it helps substantially. The ACC scale, international-student population, and no-SSN onboarding gap make a credible segment story. The strongest version is not “students need credit generally,” but: “Bilt already has student renters and rent data; it lacks a transparent bridge from demonstrated rent reliability to a bank-partner credit product.”

For judging point 2, “how much works end to end,” it helps almost not at all. Market-size figures and risk studies do not turn unavailable MCP tools into integrations. The core decisioning and issuance flow remains a simulated bank request. A CTO may appreciate the explicit missing-API list, but that is not equivalent to a working slice.

For judging point 3, “would Bilt build it,” it helps moderately. The evidence supports a plausible growth thesis, especially for student housing and partner-bank collaboration. But the risk evidence is weak for the precise decision being proposed: the cited immigrant findings do not establish default performance for international students without SSNs, and the Amex/Nova statistic is a partner claim. A skeptical CTO will ask for Bilt-specific cohort performance, loss economics, compliance review, adverse-action handling, fraud controls, and bank-partner appetite.

Between the two, **Bilt Arrival** is sharper and more memorable, while **Bilt Student** is broader but risks sounding like an underwriting deck with an MCP wrapper. **Use It Before You Lose It** has the best chance to feel like a real working Bilt product in 30 hours, provided it explicitly positions itself as a proactive “value recovery and explanation” layer—not a clone of Concierge—and clearly flags redemption-verification gaps.

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
|---|---:|---:|---|---|
| Bilt Arrival | 12% | 6% | Borderline | Sharp segment, but regulated core is simulated. |
| Bilt Student | 10% | 6% | Borderline | Credible thesis, but broad and least end-to-end. |
| Use It Before You Lose It | 22% | 12% | Yes | Best MCP fit and demoability; must differentiate from Concierge. |

# Round 5: Bilt Campus vs Before It's Gone vs Student Credit Bridge (Fri ~11:10 PM)

Prompt: research/judges-prompt-dec-11-round5.txt (Codex order; Antigravity got another order).

## Antigravity CLI (agy)

Here is a skeptical judge-panel simulation based strictly on your brief. All probabilities and feasibility calls are **guesses**.

---

### 1. Student Credit Bridge (narrow)
* **(a) CTO’s likely first objection:** Bilt already runs free opt-in Credit Boost to all three bureaus, and a partner bank issues the Bilt Card. Without bank underwriting APIs or card-issuance authority, a standalone pre-qualification rules engine isn't deployable—and tacking on one dining/fitness booking plus a Checkout housing deposit feels disjointed from credit underwriting.
* **(b) End-to-end vs. mocked:** **Real:** MCP reads rent history, autopay status, and points; one MCP dining/fitness booking (with member approval); one single-merchant staging Checkout deposit. **Mocked:** The core product—pre-qualification decisioning, partner-bank request/handoff, card application, credit reporting, and deposit-to-autopay enforcement (none exist in MCP).
* **(c) Solo feasible (~30h):** **Yes** *(guess)* — Python rules logic plus basic MCP/Checkout calls is tight and buildable solo, though compliance framing won't hide the mocked core.
* **(d) Win probabilities *(guesses, 40–50 teams)*:** **Bilt 1st: 6–10%** | **Grand Prize: 5–8%**. Weak on "how much works end to end," and the Checkout/MCP write actions feel bolted on.

---

### 2. Use It Before You Lose It
* **(a) CTO’s likely first objection:** How is this a new product rather than a scheduled wrapper on **Neighborhood Concierge** (which already books dining and fitness) and existing offer pages? Also, Checkout is guest-only without Bilt Cash or points applied—so a paid add-on doesn't actually spend member rewards—and it doesn't solve merchant-side credit acceptance failures (e.g., restaurants not knowing how to take dining credits).
* **(b) End-to-end vs. mocked:** **Real:** Almost the entire user loop—MCP reads points, Bilt Cash, all credits, Rent Day offers, tier progress, and transfer bonuses; Python ranks by value/deadline; MCP books dining/fitness after one-tap approval; Checkout handles one merchant add-on. **Mocked:** Unattended monthly Rent Day triggers (OAuth access tokens expire in 15 min, refresh 5 days, localhost redirect only), multi-merchant add-ons, and verifying POS credit redemption.
* **(c) Solo feasible (~30h):** **Yes** *(guess)* — Plays directly to your Python + LLM agent strengths, leaving time for UI polish (and potentially the UI/UX track).
* **(d) Win probabilities *(guesses, 40–50 teams)*:** **Bilt 1st: 18–25%** | **Grand Prize: 12–18%**. Directly addresses 2026 member pain (Bilt 2.0 confusion, unused credits) with the highest live E2E coverage and clear "missing API" feedback (points/Bilt Cash in Checkout, credit-redemption verification). Main risk: crowded idea space and incremental vs. Neighborhood Concierge.

---

### 3. Bilt Campus
* **(a) CTO’s likely first objection:** You're pitching a two-sided **Neighborhood OS** campus marketplace, yet MCP has no merchant-side tools, dining reservations only cover Resy/OpenTable/SevenRooms, and Checkout is pinned to a single merchant in guest mode with no points/Bilt Cash. The merchant side is mostly facade, while the student dining booking overlaps Neighborhood Concierge.
* **(b) End-to-end vs. mocked:** **Real:** MCP reads student points, Bilt Cash, credits, and Rent Day offers; MCP searches/books dining around campus after one-tap approval; staging Checkout sells one prepaid deal for *one* partner eatery. **Mocked:** Neighborhood OS merchant onboarding and slow-hour deal tools, multi-eatery Checkout, ACC student verification, and the closing student credit-line vision.
* **(c) Solo feasible (~30h):** **Borderline** *(guess)* — Building both a student planner and a convincing merchant-side Neighborhood OS view solo in ~30 hours risks thin execution.
* **(d) Win probabilities *(guesses, 40–50 teams)*:** **Bilt 1st: 12–17%** | **Grand Prize: 15–22%**. Strong story for NYU Stern judges (NYU/Columbia/Rutgers campus dining pain + two-sided business) and aligned with Bilt’s 70,000+ ACC student base and Nov 2026 Neighborhood OS launch, though mocked merchant/multi-vendor flows hurt E2E scoring with Bilt engineers.

---

### 2. Summary Table *(all probabilities & feasibility calls are guesses)*

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
| :--- | :--- | :--- | :--- | :--- |
| **Student Credit Bridge** | 6–10% | 5–8% | Yes | Core underwriting/bank handoff is mocked; Checkout and booking feel bolted on. |
| **Use It Before You Lose It** | 18–25% | 12–18% | Yes | Highest real E2E MCP value for Bilt 2.0 pain, though close to Neighborhood Concierge. |
| **Bilt Campus** | 12–17% | 15–22% | Borderline | Strong Stern/Neighborhood OS narrative and ACC fit, but two-sided scope stretches 30h solo. |

## Codex CLI

Based only on the supplied brief; all probabilities are **guesses**, assuming solid execution and 40–50 competing teams.

**Bilt Campus**

- **Likely CTO objection:** “Is this a real Bilt member pain point, or a campus dining discovery app with Bilt branding?” Merchant onboarding, campus coverage, and reliable nearby availability are the hard parts—and are not demonstrated by the listed MCP capabilities.
- **What truly runs:** Real member-value reads are plausible for points, Bilt Cash, supported credits, and Rent Day offers. A real reservation can run if the app already has a reservable venue/time and obtains approval. The stated “MCP dining search around campus” and live availability are not confirmed in the provided MCP tool list, so treat them as mocked or an external integration. Checkout can demonstrate a guest-mode staged prepaid deal, but cannot apply points/Bilt Cash.
- **~30-hour solo build:** **Borderline.** The polished two-sided student/merchant story risks diluting the working slice.
- **Win outlook:** Differentiated growth-line narrative, but weaker proof that the merchant side is real.

**Student Credit Bridge**

- **Likely CTO objection:** “This is bank underwriting and a regulated lending decision, not a product the supplied APIs can actually support.” Bilt already has Credit Boost; the MCP offers no card application, credit-reporting, issuance, or partner-bank decisioning capability.
- **What truly runs:** Rent history, autopay status, and points history can be read. A transparent *illustrative* rules engine can run locally, but the core pre-qualification, risk model validation, bank approval, and credit-line issuance are mocked. A separate real reservation/fitness booking and staged Checkout payment can work, but they do not validate the core product.
- **~30-hour solo build:** **Yes**, for a convincing demo; **no** for a convincing production claim.
- **Win outlook:** Strong career-relevant technical framing, but substantial product, regulatory, and integration credibility risk.

**Use It Before You Lose It**

- **Likely CTO objection:** “Why is this not simply a thin wrapper around Neighborhood Concierge, which already books reservations and fitness?” It must demonstrate better prioritization, explanation, and execution—not merely chat.
- **What truly runs:** This is the closest to an end-to-end supported slice: read actual member balances/benefits where exposed, generate a ranked plan, then make a dining reservation or fitness booking after explicit approval. The MCP description does not explicitly guarantee dining-credit fields or expiration/deadline fields for every value type, so “all value” and accurate urgency ranking may need disclosed assumptions or mocked metadata. Checkout can show a staging guest purchase only; it cannot use Bilt rewards.
- **~30-hour solo build:** **Yes.** It has the narrowest coherent scope and directly addresses stated member complaints about confusing/hard-to-use rewards.
- **Win outlook:** Best production-readiness path, provided the video clearly distinguishes it from Concierge and visibly handles approval before writes.

| Candidate | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
|---|---:|---:|---|---|
| Bilt Campus | **18% guess** | **12% guess** | Borderline | Memorable growth story, but too much depends on unproven merchant/search infrastructure. |
| Student Credit Bridge | **10% guess** | **14% guess** | Yes, as demo | Ambitious and thoughtful, but its core outcome is outside the available product/API surface. |
| Use It Before You Lose It | **32% guess** | **22% guess** | Yes | Best match to documented complaints and supported MCP write actions, with a tight end-to-end slice. |

# Round 6: same three ideas, with Concierge's full FAQ feature list and MCP dining search added (Fri ~11:20 PM)

Prompt: research/judges-prompt-dec-11-round6.txt (Codex order; Antigravity got another order).

## Antigravity CLI (agy)

*Note: All probabilities and feasibility calls below are guesses based solely on your brief.*

### 1. Bilt Campus
- **(a) Concierge overlap & what’s new:** Medium–high overlap on the member side. Neighborhood Concierge already books dining, surfaces partner merchants/benefits, and explains Rent Day and points. Genuinely new: packaging it for student housing (70,000+ ACC members), targeting off-peak campus dining (fitting Neighborhood OS), and selling a prepaid student deal via Checkout.
- **(b) CTO’s first objection:** “Isn’t this Concierge filtered by a campus zip code plus one hardcoded Checkout coupon? Where does live merchant supply/slow-hour pricing come from, given Checkout is pinned to one merchant in guest mode without points or Bilt Cash?”
- **(c) End-to-end vs. mocked:** Live via MCP: member points/credits/Rent Day offers, campus-area dining search, live availability, and reservation after approval. Live via staging Checkout: one prepaid deal. Mocked/conceptual: merchant onboarding, slow-hour inventory, and the closing student credit-line slide.
- **(d) Solo in ~30h:** **Yes** (narrow flow: one campus + one merchant deal).
- **(e) Probabilities (guesses):** Bilt 1st: **8–12% (guess)** — hits the student-housing growth line and Neighborhood OS, but risks looking like a thin wrapper on existing Concierge dining. Grand Prize: **3–5% (guess)** — relatable to student judges, less defensible as a standalone venture.

### 2. Use It Before You Lose It
- **(a) Concierge overlap & what’s new:** High overlap on execution. Concierge already handles dining/fitness bookings, Rent Day details, elite status, and partner exploration. Genuinely new: *proactive* expiration/value ranking in deterministic code to fix 2026 member pain (confusing Bilt 2.0 rewards, unused credits), paired with a Rent Day brief.
- **(b) CTO’s first objection:** “This is a prompt and a cron job inside Neighborhood Concierge, not a product that doesn’t exist yet. Also, why is Checkout an add-on here when it can’t spend points or Bilt Cash?”
- **(c) End-to-end vs. mocked:** Nearly everything runs live: MCP reads Bilt Cash, credits, Rent Day offers, tier progress, and transfer bonuses, and books dining/fitness after one-tap approval; Checkout staging handles the add-on. Mocked/hardcoded: any credit expiry dates not exposed by MCP and automated monthly push triggers.
- **(d) Solo in ~30h:** **Yes** (clean Python ranking + real MCP writes + one Checkout item).
- **(e) Probabilities (guesses):** Bilt 1st: **10–15% (guess)** — strongest end-to-end MCP demo solving real 2026 UX complaints, penalized by high Concierge overlap against the “doesn’t exist yet” brief. Grand Prize: **4–7% (guess)** — crisp product polish, smaller "new business" story for entrepreneurship judges.

### 3. Student Credit Bridge (narrow)
- **(a) Concierge overlap & what’s new:** Low overlap. Concierge answers account questions and books/pays; it does not translate verified rent history into a partner-bank starter-limit pre-qualification request with underwriting and under-21 compliance rules.
- **(b) CTO’s first objection:** “Our partner bank owns card underwriting and compliance, Credit Boost already reports rent to all three bureaus, and MCP intentionally omits card/credit APIs—why build a bank payload we can’t ship without bank sign-off? Also, a Checkout ‘housing deposit’ feels bolted on.”
- **(c) End-to-end vs. mocked:** Live via MCP: reading rent history, autopay, points, plus one dining/fitness booking; live via Checkout staging: housing deposit. Mocked/local: partner-bank pre-qualification submission, rules engine, and disparate-impact check (though this naturally scores the “what’s missing from MCP” bonus).
- **(d) Solo in ~30h:** **Borderline** — combining live MCP, Checkout, a defensible rules/compliance engine, and a clear 3-minute pitch in ~30 hours leaves little margin for polish.
- **(e) Probabilities (guesses):** Bilt 1st: **12–18% (guess)** — clearest “doesn’t exist yet” growth-line product with sharp MCP-gap feedback, though partner-bank realism may split engineering judges. Grand Prize: **7–12% (guess)** — strongest venture narrative for NYU Stern and guest judges if kept believable and tight.

---

### Summary Comparison

| candidate | overlap with Concierge | P(Bilt 1st) *(guess)* | P(Grand Prize) *(guess)* | solo feasible | one-line reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Bilt Campus | medium | 8–12% | 3–5% | yes | Fits student housing + Neighborhood OS, but thin without real merchant supply. |
| Use It Before You Lose It | high | 10–15% | 4–7% | yes | Most live end-to-end and fixes Bilt 2.0 pain, yet feels like a Concierge feature. |
| Student Credit Bridge | low | 12–18% | 7–12% | borderline | Most original growth-line wedge, but core bank underwriting is local and risky to finish solo. |

## Codex CLI

All probabilities below are guesses, based only on the supplied brief and assuming polished execution.

**Student Credit Bridge**

- **Concierge overlap / new:** Low overlap. Concierge handles account questions and actions in-app; it is not described as assessing credit eligibility. The genuinely new part is an explainable, rent-history-based pre-qualification workflow.
- **Likely CTO objection:** “This is regulated bank underwriting, not a feature prototype.” The MCP cannot apply for or issue a card, and a rules-engine result is not a real pre-qualification or adverse-action process.
- **End to end:** MCP reads plus dining/fitness booking and staging Checkout can be real. The core credit decision, bank handoff, limit, approval/decline, and housing-deposit merchant flow are simulated.
- **~30-hour solo build:** Borderline. It is easy to overbuild policy slides instead of a convincing product slice.
- **Win likelihood:** Bilt 1st: **5% guess**. Grand Prize: **2% guess**.

**Bilt Campus**

- **Concierge overlap / new:** Medium-high. Concierge already personalizes with member data, finds restaurants, makes reservations, surfaces merchant benefits, and supports fitness. New: a campus-specific activation loop—student-value plan plus merchant slow-hour acquisition—and an explicitly campus-focused launch.
- **Likely CTO objection:** “Why isn’t this merely a Concierge prompt plus a merchant-sales deck?” The merchant onboarding, partner economics, and campus supply are the important parts but are not supported by the listed APIs.
- **End to end:** Reading member value, restaurant search/availability, approved reservation, and a staged Checkout payment can be real. Merchant enrollment, student deal funding/redemption, and the claim that a deal drives slow-hour traffic are mocked or inferred.
- **~30-hour solo build:** Yes, if scoped to one campus, a few seeded partner offers, and one excellent reservation-to-purchase path.
- **Win likelihood:** Bilt 1st: **14% guess**. Grand Prize: **5% guess**.

**Use It Before You Lose It**

- **Concierge overlap / new:** High. Concierge already explains rewards, makes dinner reservations, books fitness, handles Rent Day information, and can personalize from activity. New: proactive, cross-benefit prioritization and a recurring “what to use this week” brief.
- **Likely CTO objection:** “Can you reliably know what will expire, what is actually redeemable, and whether a reservation uses a credit?” The listed MCP capabilities do not expressly promise expiry dates, dining-credit redemption, or merchant acceptance. The supplied complaints make this especially dangerous.
- **End to end:** Fitness booking with credit can be real; reservations can be real. A reservation is not proof that a dining credit was successfully used. Checkout is real staging, but it cannot apply Bilt Points or Bilt Cash. The monthly proactive brief needs a simulated scheduler/notification unless another channel exists.
- **~30-hour solo build:** Yes, and it is the easiest to demo cleanly—but it risks looking like a Concierge feature already implied by the FAQ.
- **Win likelihood:** Bilt 1st: **10% guess**. Grand Prize: **4% guess**.

| Candidate | Overlap with Concierge | P(Bilt 1st) | P(Grand Prize) | Solo feasible | One-line reason |
|---|---:|---:|---:|---|---|
| Student Credit Bridge | Low | 5% guess | 2% guess | Borderline | Strong new idea, but core value is regulated and simulated. |
| Bilt Campus | Medium | 14% guess | 5% guess | Yes | Best differentiated growth narrative if merchant side is framed honestly. |
| Use It Before You Lose It | High | 10% guess | 4% guess | Yes | Best working demo, but closest to existing Concierge behavior. |
