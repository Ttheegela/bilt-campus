# Ideas v3: what to build at eeg/hack (Fri Dec 11, 9:30 PM)

Written after building opened at 8 PM. Sources: hack.nyueeg.org tracks, rules and schedule pages (read 9:25 PM), the event Discord (announcements, faqs, links, support, bilt-track, whop-track, string-track, netlify-track), the Bilt Hackathon Track Guide PDF (Miles Love, posted 7:35 PM), mcp.bilt.com/docs and the Bilt Checkout SDK docs at developers.bilt.com.

## 1. What changed since the handoff

**Bilt track is announced, and it changes everything.** The challenge is only in the Discord PDF. The site still says "announced soon".
- Brief: "Build a working slice of a Bilt product that doesn't exist yet, using the live Bilt Member MCP and Bilt Checkout."
- Pick a current line (rent, dining, travel, the card) or a growth line (mortgage, condo/HOA, student housing).
- Judged on three things: (1) how clearly it ties to a real Bilt member problem, (2) how much works end to end, (3) whether Bilt would want to build it for real.
- Bonus: say what is missing from the MCP or Checkout that would unlock the idea.
- Bilt's idea starters: agentic shopping into Checkout, move-in concierge, HOA/condo marketplace, dining night-out planner, homeownership starter list. Expect many teams to build these.
- Prize $1,500. Judges are Bilt's CTO and engineers.

**Other tracks**
- Best Consumer App is gone. It is now **Best UI/UX**: "the most polished, intuitive user experience". Same prize ($600 / $400, plus a Vert interview) and the same judges (Vert's co-founder and CTO). No retention loop is required any more.
- **Grand Prize**: $3,500 is confirmed. Still judged by EEG and a guest judge, who is still "announced soon". Top performers get Bilt interviews.
- **Peri Forward Deployed**: the partner list is longer: Cognition, Ephemeral, Poetic, Magic, August, Psyrin, InfraHub, Petra Labs, Sea12 and Sequence Holdings, plus Peri's private talent network. The site no longer spells out "name the business, person, role and one piece of evidence", but plan on providing all four anyway. Peri has no Discord channel.
- **Netlify**: to qualify you must deploy on Netlify **and** use Netlify Server (a long-running Node backend). Credits coupon is in #netlify-track.
- **Whop**: judged by Whop's university team. First place also gets a Whop interview, and anyone building on the Whop API gets a t-shirt. The site no longer shows the monetization requirement or the 25-point rubric from Dec 10. Discord says a Whop guide is coming (not posted as of 9:40 PM). Students get $25 in Whop credits by signing up with a .edu email at edu.whop.com/students (posted 9:34 PM).
- **String**: prizes are now dinners (any restaurant, Sunn's, La Palapa), judged by String's engineering team. Get $20 credits with a .edu email at usestring.ai/eeg-hackathon.

**Rules and logistics**
- One submission per team, entered in as many tracks as you like (confirmed in #support).
- Floors 2 and 3 only. You can come and go with ID.
- Sunday is mandatory: no-shows can't win.
- Judges watch videos 9-10 AM Sunday and visit tables 10 AM-12 PM. The schedule is otherwise as in the handoff. However, the older #submissions post (Dec 8) says videos 8-9 AM and table demos from 9:30 AM, so be at your table by 9:30.
- A printing booth opens Saturday night, for demo and pitch handouts.

**Free credits**
- Vercel: $30 in AI credits. Needs a Pro trial; cancel it within 14 days.
- Massive: 40 GB of residential proxy.
- Netlify: coupon in #netlify-track.
- Factory: $60, expired at 7:45 PM.

## 2. What the Bilt tools actually do (from the docs)

**Bilt Member MCP (production, your real account)**
- **Reads:** points, tier and earning history; Bilt Cash; travel and rent credits; transfer partners and current transfer bonuses; Bilt Card balance, due date, transactions, statements and spend summaries; rent balance, history, autopay status, leases and units; mortgage; trips and airline credits; fitness credits and bookings; cardholder benefits and Rent Day offers (`get_offers`).
- **Writes (only six tools):** `make_reservation`, `cancel_dining_reservation` (Resy, OpenTable, SevenRooms), `book_fitness_class` (points or a fitness credit), `cancel_fitness_classes_booking`, `freeze_bilt_card`, `unfreeze_bilt_card`. The docs say an assistant should show the action and get the member's OK first.
- **Not available:** rent payments, autopay changes and point transfers.
- **Sign-in:** OAuth with PKCE, public client `hackathon-connector`, and redirect only to `localhost:45454` or `127.0.0.1:45454`. **The part that signs a member in must run on your laptop.** A deployed site cannot sign members in.
- **Limits:**
  - Access tokens last 15 minutes; refresh tokens last up to 5 days.
  - 60 calls per minute.
  - Access is revoked the Monday after the event.
- **Errors:**
  - A declined booking returns `success: false` with an `error_code`.
  - `[ACCESS_NOT_ENABLED]` means the account or client isn't enabled, and reconnecting won't help.
- **Fast first look:** `claude mcp add --transport http --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp`, then `/mcp` and sign in.

**Bilt Checkout (staging, test cards, no real money)**
- **How a payment works:**
  - Your server gets a token with client credentials.
  - It then creates a hosted session with USD line items, sending an `Idempotency-Key` on every POST.
  - The customer opens `staging.biltrewards.com/checkout/{sessionId}#launchCode=...` within about 5 minutes and pays with a test card.
- **Redirects** may go to `http://localhost`. Confirm the outcome with a session read, because webhooks need onboarding.
- **Restrictions:** pinned to one merchant, guest mode only. **No Bilt points or Bilt Cash are applied.** It is unknown whether the hackathon client may send its own line items; the quick start runs in about 10 minutes and answers that.
- **Credentials:** the staging client ID and secret are in the PDF. Keep the secret on the server only. Never paste it into front-end code, a repo or a screenshot.

**Consequences for any idea**
- The real demo runs locally.
- Netlify Server can still hold the Checkout secret and serve the demo page, which qualifies for Netlify.
- What a demo shows depends on what your own Bilt account contains. An account with no card, no rent and no credits returns mostly empty reads.

## 3. Every earlier idea, re-judged

| Idea | New verdict |
|---|---|
| Open or Not | Out. It doesn't touch the MCP or Checkout, so it has no Bilt track chance at Bilt's own event. Keep it only as a Peri fallback. |
| Tonight's Crowd | Out. No Bilt tie and no data. |
| Invoice Watch | Out. Merchant-side with no MCP use; MarginEdge and Ottimate exist. |
| Someone's Home | Out. Good data but no Bilt MCP or Checkout use. |
| Standing Dinner | Revived. The MCP books Resy, OpenTable and SevenRooms, which removes the old blocker that sites block bots. But it overlaps Bilt's "night out" starter. Shortlisted as #4. |
| Regulars | Out. Swarm, Beli and Blackbird exist, and there is nothing for the MCP to do. |
| Points Check / Perk Radar | **Reborn as #1.** The MCP now gives real balances, credits and offers, and it can book. The pitch is no longer "Bilt loses your points". It becomes "Bilt 2.0 gives you more kinds of value than you can track, so an agent spends it for you". |
| Stoop / Listing check | Its NYC building data feeds #2, the move-in concierge. |
| Walkable basket | Out. |

## 4. Shortlist, ranked

### 1. Before It's Gone: your Bilt value, turned into a booked week

**Pitch.** Sign in with Bilt. The agent reads everything the member holds: Bilt Cash, dining, fitness, travel and rent credits, Rent Day offers, tier progress and transfer bonuses. Code ranks it by value and deadline. The agent turns the top items into two or three concrete actions for this week, for example a Thursday table at a Bilt dining partner that uses the dining credit, or a Saturday class paid with the fitness credit. Each action is booked through the MCP after one tap of approval. A paid add-on (a prepaid tasting menu or class pack) goes through Bilt Checkout. The retention hook is a Rent Day brief on the 1st of each month ("here's what you earned and what's about to expire"); this absorbs idea G below.

**Real member problem (judging point 1).** This targets the loudest 2026 Bilt complaints: credits that are hard to use and rewards that are confusing since Bilt 2.0 (X posts, Trustpilot, eMarketer; see `claude-code-handoff.md`). Frame it constructively: more value used means more partner bookings for Bilt.

**Tracks**
- **Bilt.** It fits all three judging points and is not one of Bilt's starters.
- **Grand Prize.** A live agent acting on a real account is a strong demo.
- **Best UI/UX.** It is one calm screen with a value meter and an approve button.
- **Netlify.** Put the Checkout backend and the demo page on Netlify Server.
- **Peri:** only if you consult a real business (see risks).
- **Whop and String:** skip.

**What each judge rewards**
- **Bilt CTO and engineers:**
  - A real member problem.
  - Real MCP calls and a real booking, end to end.
  - A product they'd ship, plus the bonus list of what's missing.
- **EEG and the guest judge:** a clear story, polish and "it actually works".
- **Vert:** fewest taps and clear hierarchy.
- **Netlify:** a real use of Netlify Server.

**Closest existing products**
- Bilt's own Neighborhood Concierge (beta since Feb 26, 2026). It manages reservations and books fitness classes, but it waits to be asked. This one starts from what you're about to lose.
- MaxRewards tracks card credits and sends expiry reminders.
- CardPointers tracks offers.
- AwardWallet tracks points expiry.

None of these books against Bilt's partners.

**Solo feasibility.** Yes. It needs about six read tools, one ranking function, one LLM step that writes text and picks among real options, two write tools behind an approve button, and one Checkout session. It plays to Python and agent skills.

**Strongest 10 seconds of the video.** The screen shows the real account: "$X of value you haven't used". The agent proposes "Thu 7:30 PM, table for 2 at [partner], uses your dining credit". Tap Approve, and a live confirmation comes back from the restaurant's booking system through the Bilt MCP.

**Risks**
1. **Thin account.** Your account may hold almost no credits. Check this first (section 5). Mitigations:
   - Team up with someone who has a Bilt Card.
   - Show real calls plus a clearly labelled sample profile.
   - At the table, offer Bilt judges a sign-in with their own account. Only if they want to; it puts their data on your screen.
2. **Expiry dates may not be in the MCP.** If not, rank by value only and put `expires_at` on the "missing" list. Never invent dates.
3. **Real bookings.** Book once for the video, then cancel right away with the cancel tool.
4. **Checkout feels bolted on.** Only one merchant, and guest mode can't spend Bilt Cash. Turn this into the bonus slide: "With member-linked Checkout, the agent pays with the Bilt Cash that's about to expire. Here is the API shape we'd need."
5. **Crowding.** Antigravity guesses that some teams will drift into credit planners too. The deadline ranking and the "missing from MCP" list are what set this one apart.

### 2. Move-in Concierge grounded in building records

**Pitch.** A renter enters a new NYC address. City records for that building (HPD complaints, heat, pests, open violations) shape a move-in bundle; for example, a space heater is added because the building had N heat complaints this season. The bundle is checked out through Bilt Checkout. The MCP then checks the lease and rent autopay and suggests nearby Bilt dining and fitness partners for the first week.

**Tracks:** Bilt, Grand Prize, Best UI/UX, Netlify.

**What judges reward:** both Bilt tools used naturally, and a strong NYC story.

**Closest existing products:** Updater (move-in concierge sold to property managers), Bilt's own starter list, and StreetEasy and RentHop building info.

**Solo feasibility:** borderline. It means three systems (city data, Checkout, MCP) in about 30 hours, and NYC Open Data is slow (2-13 s per first lookup).

**Strongest 10 seconds:** type a real address. The building's real heat complaint count since Oct 1 appears, the space heater drops into the cart with that reason, and the Bilt Checkout page is paid.

**Risks:**
- It is a Bilt starter, so it is likely crowded.
- Weak member-problem evidence (no member complaints found about moving).
- Framing heat complaints can read as anti-landlord, and landlords are Bilt's customers.

### 3. Standing Dinner (night-out agent)

**Pitch.** A weekly dinner for a group of friends. The agent picks a Bilt dining partner, checks live availability and books through the MCP.

**Tracks:** Best UI/UX, plus a weak Bilt fit (overlaps the starter; Checkout has no natural place).

**Closest existing products:** Resy, OpenTable, Beli, Dorsia, Blackbird.

**Solo feasibility:** easy. It needs only dining search and booking, so it works even on an empty account.

**Strongest 10 seconds:** "4 people, Thursday, near Union Square", then a 7:30 PM table is booked.

**Risks:**
- Low novelty for Bilt engineers.
- Only the host can sign in, because of the localhost redirect.

This is the **fallback if your account turns out empty**.

### 4. Card Watch

**Pitch.** The agent reads Bilt Card transactions and flags duplicates, new subscriptions and unusual spend. With your OK it can lock the card through the MCP.

**Tracks:** Bilt (weak), Grand Prize (weak).

**Feasibility:** easy to build and a good fit for data science work, but it needs a Bilt Card with real transactions.

**Risks:** every bank app already does this, and it touches Bilt's support and fraud pain in front of its CTO.

**Dropped from the shortlist:**
- HOA/condo building services: generic Checkout chat, crowded starter, no MCP use.
- Rent Day Brief alone: a demo dated Dec 11-13 is far from the 1st, so it is merged into #1 as its retention hook.

## 5. Independent check (Antigravity, blind order, no favourite marked)

Its ranking: Before It's Gone (D) > Move-in Concierge (B) > Rent Day Brief (G) > Card Watch (A) > Standing Dinner (F) > Building Services (E) > Open or Not (C).

What I checked:
- Its points about the localhost-only sign-in, the guest-mode Checkout and the thin-account risk match the docs.
- It says Checkout is "explicitly required". The brief says "using the MCP and Checkout", but the three judging points don't score Checkout. So use it, but it isn't a gate.
- It labels its crowding claims as guesses. I treat them as guesses too.

## 6. Recommendation: Before It's Gone

Enter it in Bilt, Grand Prize, Best UI/UX and Netlify, and in Peri if consulting Bilt counts (see section 7). It is the only shortlisted idea that:
- hits Bilt's real member pain head-on,
- isn't on Bilt's starter list,
- leads with a live action, and
- falls back cleanly to Standing Dinner if the account data is thin.

The bonus "missing from MCP/Checkout" list comes out of the build for free.

**Design rules**
- Code computes every number. The LLM only writes text and picks among options the MCP returned.
- Every write tool goes behind an explicit Approve.
- No tokens in logs, screenshots or the repo.
- Run the app locally for the MCP sign-in. Deploy the Checkout backend and demo page on Netlify Server.

**Go/no-go checks, Friday 10 to 11:30 PM** (about 90 minutes; decide by midnight)
1. Sign in to the Bilt MCP from Claude Code with your own account. Ask it to list every kind of value you hold and the Rent Day offers. **If you see no credits, no offers and no card,** either find a teammate with a Bilt Card or switch to Standing Dinner.
2. Does dining search show tomorrow's availability near 837 Washington St? Does any response carry an expiry date?
3. Run the Checkout quick start with the staging credentials. Does a test-card payment reach `COMPLETED`, and may you send your own line items?

**What must be true by Saturday noon**
- [ ] Your own app signs in through PKCE on `localhost:45454` and refreshes the 15-minute token without a manual re-login.
- [ ] Real MCP responses from your account are saved as fixtures (no tokens in them). You know exactly which fields exist.
- [ ] A ranking function turns those responses into a sorted "value at risk" list, with one runnable check.
- [ ] One real write has worked end to end: approve, `make_reservation` or `book_fitness_class`, a confirmation, then cancel.
- [ ] One Bilt Checkout staging session has been created by your server and paid with a test card, and the session read shows `COMPLETED`.
- [ ] The Netlify deploy is live, with Netlify Server holding the Checkout secret.
- [ ] The 3-minute video storyboard is written, built around the 10-second booking moment.

**Saturday afternoon and night**
- Polish the one screen for Best UI/UX.
- At the 2 PM Bilt engineers' talk, ask whether expiry dates and member-linked Checkout (Bilt Cash at checkout) are planned. Their answer goes into the bonus slide.
- Optional Peri attempt, about 1.5 hours: talk to the manager of a nearby Bilt dining partner about slow weeknights. Get their name, role and one number, and show how members with unused dining credits fill those tables. If you skip it, don't enter Peri.
- Record the video Saturday night and submit by about 6 AM Sunday. Be at the table at 10.

## 7. Track plan: which extra tracks to add (Discord re-checked Fri 9:40 PM)

**What the re-check found**
- No channel has any pinned posts.
- Nothing new since the first read at 9:30 PM, apart from Whop's $25 student credit.
- No Discord channel or written rubric exists for Peri, Best UI/UX or the Grand Prize. Only Bilt (the PDF) and Netlify (the qualifying rules) give written criteria.
- One submission can enter any number of tracks, confirmed in #support.

**What each add-on actually requires**
- **Netlify.** You must deploy on Netlify and use Netlify Server.
  - Netlify Server is one Node file, `netlify/server/index.ts`. Express, Hono or Fastify work as they are.
  - It is in Early Access on credit-based plans and needs Netlify CLI 27.17 or later.
  - The free plan allows 1 instance. The server scales to zero after 5 idle minutes, so wake it before recording.
  - For accounts created before Dec 16, billing starts Jan 7, 2027. Use the coupon in #netlify-track.
- **String.** Challenge text: "build the best product using String's agentic stealth browser". Its own examples are sniping hard-to-book NYC tables the second they open, and sportsbook arbitrage. You get $20 in credits with a .edu email.
- **Whop.** The API covers payments, payouts, chat and apps, with SDKs in TypeScript and Python. The monetization rule and 25-point rubric from Dec 10 have not been reconfirmed.
- **Peri.** Solve a real problem for a real business you consult during the event; name the business, the person, their role and one piece of evidence. Peri gives a talk Saturday at 3 PM.

### Before It's Gone: 5 tracks

| Track | Add? | Extra cost | What it takes |
|---|---|---|---|
| Bilt | Core | 0 | The build itself. |
| Grand Prize | Core | 0 | The build itself. |
| Best UI/UX | Yes | 2-3 h of polish on Saturday afternoon | One calm screen: a value meter, 2-3 proposed actions, and one Approve button each. |
| Netlify | Yes | 1-2 h, if the whole app is one Node/TypeScript server from the start | (1) Run the agent loop and the Checkout backend on Netlify Server, with the Checkout secret in Netlify env vars. (2) Stream the agent's steps to the page over a WebSocket; that is the kind of use Netlify advertises Server for. (3) Locally, `netlify dev` runs the same server, so MCP sign-in works on `localhost:45454`. The deployed copy runs on saved fixtures plus live Checkout. Trade-off: TypeScript instead of Python. |
| Peri | Yes, if Bilt counts as the business | 30-60 min | Frame it as forward deployed work: Bilt is the client and its production MCP is the system you deployed into, so the "missing from MCP/Checkout" list doubles as your field report. Steps: (1) At the 2 PM Bilt engineers' talk, get one engineer's name, role and a quote or number about members' unused value. (2) At Peri's 3 PM talk, ask whether consulting Bilt counts. (3) If it doesn't, either consult a nearby Bilt dining partner's manager about slow weeknights (about 2 h, 3-5 PM before the dinner rush) or skip Peri. |
| String | **Drop** | n/a | The only honest use is reading public restaurant pages, which is too thin to win. And a stealth browser built to get past anti-bot checks sits badly beside Bilt's partner-API story when Bilt's CTO is judging. |
| Whop | **Drop** | 3-4 h | Selling a Bilt member feature through Whop answers Bilt's third question ("would we build it for real?") with no, and it costs half a night. |

### Standing Dinner (fallback): 5 tracks if Whop is added

| Track | Add? | Extra cost | What it takes |
|---|---|---|---|
| Bilt | Weak to medium | 0 | It overlaps Bilt's "night out" starter. Lean on the bonus list of what's missing. |
| Grand Prize | Medium | 0 | |
| Best UI/UX | Yes, its strongest track | 2-3 h | Group flow on a phone-sized screen. |
| Netlify | Yes, a strong fit | About 2 h | Friends vote on the time and place in a shared live room over a WebSocket on Netlify Server. Only the host signs in to Bilt, locally. |
| Whop | Only if the Bilt account check already failed | 3-4 h | Friends pay a dinner deposit through a Whop checkout and the organiser gets the payout; a small fee is the business model. It replaces Bilt Checkout in the story, so add it only when Bilt is no longer the main target. |
| Peri | Optional | About 2 h | Consult a restaurant about group bookings or no-shows. |
| String | **Drop** | n/a | Sniping tables on Resy, OpenTable or Tock breaks those sites' rules and undercuts the partner bookings Bilt sells. |

### Time budget (Before It's Gone, solo, from about 10 PM Friday)

| Work | Hours |
|---|---|
| Core build | 22-24 |
| Netlify | 1-2 |
| UI/UX polish | 2-3 |
| Peri conversations | 0.5-1 |
| Video and Devpost | 2 |

That fits before an 8 AM submission with about 4-5 hours of sleep. If the core misses the Saturday-noon checklist (section 6), drop the add-ons in this order: Peri, then Netlify, then UI/UX polish.

Also print a one-page "what's missing from the Bilt MCP and Checkout" at the Saturday-night printing booth, and hand it to the Bilt judges at the table.

## 8. Second opinion: Antigravity and Codex, judging as Bilt's CTO (Fri ~9:45 PM)

**Setup**
- Both CLIs got the same prompt: Bilt's brief and judging criteria, what the MCP and Checkout can and can't do, Bilt's context and member complaints, a solo builder with about 30 hours left, and a "production-ready for Bilt's CTO" framing.
- Each got the same eight ideas in a different random order, with no favourite marked. Kitchen Cart (Bilt's own "stock my kitchen" starter) was added as a baseline.
- Raw answers are in `research/judges-dec-11.md`; the prompt is in `research/judges-prompt-dec-11.txt`.

**Win chances.** Every number is the model's own guess. With about 45 teams, a random team's chance is about 2%.

| Idea | Antigravity: Bilt 1st / Grand Prize | Codex: Bilt 1st / Grand Prize | Average | Solo (agy / codex) |
|---|---|---|---|---|
| Before It's Gone | 18% / 12% | 17% / 8% | **17.5% / 10%** | yes / borderline |
| Card Watch | 6% / 5% | 15% / 7% | 10.5% / 6% | yes / yes |
| Rent Day Brief | 7% / 5% | 12% / 5% | 9.5% / 5% | yes / yes |
| Move-in Concierge | 9% / 8% | 6% / 3% | 7.5% / 5.5% | borderline / borderline |
| Standing Dinner | 3% / 4% | 9% / 4% | 6% / 4% | borderline / borderline |
| Building Services | 5% / 4% | 7% / 3% | 6% / 3.5% | borderline / borderline |
| Kitchen Cart (Bilt starter) | 3% / 2% | 8% / 3% | 5.5% / 2.5% | yes / yes |
| Open or Not | 0% / 2% | 0% / 1% | 0% / 1.5% | no / yes* |

\* Codex: buildable, but not a convincing Bilt submission.

**Where they agree**
- Before It's Gone is first for both the Bilt track and the Grand Prize.
- Open or Not is last.
- Kitchen Cart, Move-in Concierge and Standing Dinner are crowded, because they copy Bilt's starters. Building Services also copies a starter (Antigravity).

**Where they disagree**
- The second place. Antigravity picks Move-in Concierge for its NYC story. Codex ranks Move-in near the bottom, because stale public records could make the recommendations wrong.
- Codex puts Card Watch second. That idea needs a Bilt Card with real transactions, and neither model knows whether Tarun's account has one.
- So the gap between the first idea and every other one is consistent; the order below it is noise.

**The CTO's likely first objections to Before It's Gone, and the answers**
1. Antigravity: "How is this different from Neighborhood Concierge?" **Answer:** Concierge waits to be asked. This starts from what the member is about to lose and proposes the plan.
2. Antigravity: "Checkout can't apply Bilt Cash anyway." **Answer:** agree, and make it the bonus slide. With member-linked Checkout, the agent would pay with the Bilt Cash that's about to expire.
3. Codex: "Can you truly verify and help redeem these benefits, rather than inventing value?" **Answer:** this is the one that decides it. Every item on screen must come from an MCP field, with its source shown. If the MCP doesn't say which restaurants take the dining credit, say so; don't guess.

**Claims I checked**
- Both models say "webhook confirmation" for Checkout. Webhook endpoints are registered with Bilt during onboarding, so the hackathon setup probably has none. The docs allow a session read as the fallback, so use that and say so.
- Antigravity's "no hotel credit toggle" as an MCP gap is wrong. That complaint is about Bilt's own app checkout, not the MCP. Don't use it.
- Neither model can know how many teams pick each idea. Treat their crowding claims as guesses, like the percentages.

**Production-ready checklist for the CTO demo** (both models' lists combined; this is what separates "a product" from "a demo")
- [ ] OAuth PKCE sign-in plus silent refresh of the 15-minute token. Tokens never appear in logs, the UI or the repo.
- [ ] Scope cut to 2-3 kinds of value (Codex's advice), for example the dining credit, the fitness credit and Rent Day offers. Depth beats breadth.
- [ ] Deterministic ranking in code, one line of explanation per item, and the source tool shown for each number. One runnable test on the ranker.
- [ ] An approval card before every write tool, plus an audit log of each call (tool, time, outcome). This mirrors how Bilt logs MCP calls.
- [ ] Error handling the CTO can see:
  - A declined booking (`success: false` with an `error_code`) produces a sensible next step.
  - `[RATE_LIMITED]` waits `retry_after_seconds`.
  - `[ACCESS_NOT_ENABLED]` shows a clear message.
- [ ] Reads cached to stay well under 60 calls per minute.
- [ ] Checkout:
  - a fresh `Idempotency-Key` on each attempt,
  - the client secret on the server only,
  - the outcome confirmed by session read, not by the redirect.
- [ ] A one-page "what's missing from the MCP and Checkout" list, printed for the table: expiry dates (if absent), member-linked Checkout with Bilt Cash, which merchants accept which credit.

**Verdict.** Both independent judges agree with the recommendation in section 6: **build Before It's Gone.** Cut it to 2-3 kinds of value and make the checklist above visible in the demo. If the account check in section 6 shows little to work with, choose by what the account does have:
- **A Bilt Card with transactions but no credits:** Card Watch (Codex's #2).
- **Points, rent history and Rent Day offers, but no credits or card:** Rent Day Brief.
- **Nearly empty:** Standing Dinner, which needs only dining search and booking.

## 9. Tarun's idea: Bilt Student for international students (judged Fri ~10:10 PM)

**The idea, in three parts**
1. Before arriving, a student creates a Bilt account and searches for student housing. Rent paid through Bilt builds US credit history. After getting an SSN, the student applies for the Bilt Card with a higher limit.
2. A low-limit card right after arrival, using a passport and I-20 the way some banks do.
3. UNiDAYS / Student Beans-style student discounts.

**Facts checked**
- **Bilt already reports rent to all three bureaus for free.** The program is Credit Boost: opt-in, includes past payments, and can sometimes give credit-invisible renters a score. Bilt's own page says the history can't be used until 12 months are identified. So "rent builds credit" already exists; only "before you have an SSN" would be new.
- **Some issuers accept a passport instead of an SSN for student cards.** Secondary sources say this for Bank of America (in person, with an I-20), Firstcard and others. American Express takes foreign credit history through Nova Credit for some countries. There's no public information on whether the Bilt Card accepts an ITIN or a passport.
- **Bilt's tools can't do most of it.** The MCP has no account creation, housing search, Credit Boost enrollment or status, card application or limit tools. Checkout is one merchant in guest mode, with no student verification or discount catalog.

**Both judges.** Same prompt and the same five ideas, each CLI in its own random order. Raw answers are in `research/judges-dec-11.md`, round 2.

| Idea | Antigravity: Bilt 1st / Grand Prize | Codex: Bilt 1st / Grand Prize |
|---|---|---|
| Before It's Gone | 20% / 12% | 22% / 11% |
| Card Watch | 6% / 3% | 16% / 10% |
| Rent Day Brief | 10% / 4% | 12% / 7% |
| Move-in Concierge | 9% / 6% | 7% / 5%* |
| **Bilt Student** | **3% / 2%, ranked last** | **1% / 1%, ranked last** |

\* Codex marked Move-in "not solo-feasible" because the prompt only listed Bilt's tools. NYC Open Data was checked on Dec 10 and works, so that point is unfair to Move-in.

**Why the student idea scores last**
- Both judges expect the CTO's first objection to be the same: Bilt already offers Credit Boost, and underwriting, ID checks (KYC) and card issuing belong to the partner bank. Since the MCP has none of these, almost the whole pitch would be mocked.
- That hits Bilt's judging point 2, "how much works end to end", hardest.
- Codex adds that it proposes regulated lending, and that some claims could mislead.

**What could actually be built.** Both judges suggest the same narrow slice: a "student credit-readiness" page for a member who is already signed in. It would read their lease, rent and card through the MCP, show what Credit Boost would do, book one first-week class or dinner, and make one Checkout purchase. Everything else would be labelled as future integrations. Both judges still rank this slice below the other four ideas.

**Verdict: don't build Bilt Student as the main project.** Use it at no build cost instead: make it the closing "what Bilt could become" slide of Before It's Gone, as part of the bonus "what's missing" list. The list would read:

> To serve international students, the MCP and Checkout would need:
> - account creation before an SSN, with a passport and I-20,
> - Credit Boost enrollment and status tools,
> - a student-housing listing search,
> - card pre-qualification using rent history, and
> - student verification for discounts.

This shows Bilt's student housing line was considered, and it keeps your idea in the pitch without spending build hours on mocked banking.

## 10. Bilt Arrival: the student idea with the Zolve model, market and risk data (Fri ~10:50 PM)

### How Zolve works
- **Partner banks issue the card.** Zolve is a fintech, not a bank. Cards are issued by Community Federal Savings Bank, Continental Bank or The Bank of Missouri, so there are no branches and you apply in the app.
- **No SSN needed.** The bank approves you with a passport, visa and I-20, sometimes plus income.
- **Terms:** limits of $500-$10,000 with no deposit, and an APR of 19.5%-39.5%. A higher limit comes once you have an SSN.
- **Scale:** in March 2025 it raised $251M ($51M equity plus a $200M warehouse debt line). It reports about 750,000 customers and $25M net revenue.

### Why it fits Bilt
- **Same structure.** Bilt is also a program on top of a partner bank.
- **Bilt already houses students.** Its partnership with American Campus Communities started April 2025, and ACC says 70,000+ Bilt members moved into ACC housing by Sept 2026. In Nov 2026 Bilt added TenantKey, student housing software.
- **Rent reporting already exists:** Credit Boost.
- **The missing piece is the card before an SSN.**

### Market
- 1,146,163 international students in 2025/26 (Open Doors 2026, -2.7%).
- New enrollment fell about 17.7% to about 228,000, the second yearly drop in a row. Graduate students fell 13% and master's students 22%. India sent 339,435 students.
- So the base is large but new arrivals are shrinking. Say so in the pitch.

### Risk evidence
- A working paper using a 10% TransUnion sample (2000-2024) finds immigrants have scores 27 points higher and persistently lower delinquency once they are in the system.
- American Express reports Nova Credit-approved newcomer accounts were 79% less likely to be delinquent than prime domestic accounts. This is a partner's own claim.
- No public default data exists for students without an SSN. The honest answer is a pilot with American Campus Communities: low starting limits, autopay required, and limit increases tied to on-time rent.

### What was judged

| Step | Real or simulated |
|---|---|
| 1. Before arrival: pick a Bilt partner building, pay the deposit through Bilt Checkout | **Real** (staging payment) |
| 2. A transparent starting-limit engine (I-20 funding, rent commitment, on-time rent, optional foreign credit), labelled as the request Bilt would send its bank | **Simulated** |
| 3. After arrival: MCP reads rent history, points and offers to show credit readiness, then books a first-week dinner or class | **Real** |
| 4. Market slide and missing-APIs list | Slides |

### Round 3 results
Each tool got the same three ideas in its own random order. The numbers are guesses.

| Idea | Antigravity: Bilt / Grand Prize | Codex: Bilt / Grand Prize | Average | Solo |
|---|---|---|---|---|
| Before It's Gone | 12-18% / 8-13% | 14% / 10% | **~14.5% / ~10%** | yes / yes |
| Bilt Arrival | 8-12% / 10-15% | 9% / 12% | **~9.5% / ~12%** | borderline / borderline |
| Card Watch | 3-5% / 2-4% | 6% / 5% | ~5% / ~4% | yes / yes |

Both judges agree on how the market evidence affects Bilt's three judging points:
1. **Real member problem:** it helps.
2. **Works end to end:** it doesn't help at all.
3. **Would Bilt build it:** it helps somewhat. The risk data is indirect, and the bank and compliance questions stay open.

### Expected prize value
Probability times prize, guesses only:
- **Before It's Gone:** 0.145 × $1,500 + 0.10 × $3,500 ≈ **$570**
- **Bilt Arrival:** 0.095 × $1,500 + 0.12 × $3,500 ≈ **$560**

This is a tie within the noise of two models' guesses.

### How to choose between them

| | Before It's Gone | Bilt Arrival |
|---|---|---|
| Better for | The Bilt track, judged by Bilt's CTO | The Grand Prize (Stern entrepreneurship club and a guest judge) |
| Solo risk | Lower: both say "yes" | Higher: both say "borderline", with two flows to join |
| Shows | AI-engineering skill: agent, tool calls, approval gates | Product and strategy skill, plus a rules engine |
| Weak spot | Needs credits or offers in your Bilt account | The core (the card) is simulated; enrollment is shrinking |
| Bilt's own words | Hits Bilt 2.0 complaints | Bilt named student housing as a growth line |

**If you pick Bilt Arrival**, these keep the CTO's score up:
- Show it as one timeline (before you land, day 1, month 3, month 12), not two separate apps.
- Label every simulated step on screen, for example "Bilt would send this to its issuing bank".
- Make the Checkout deposit and the MCP booking real.
- Put the enrollment decline on the market slide yourself.
- End with the missing-APIs list.

## 11. Bilt Student for all students, local and international (Fri ~11 PM)

### Tarun's change
Serve every student, not only international ones. Students would use Bilt offerings (hotel reservations, community programs) to build credit history and get credit right away.

### Fact check
- **Hotel bookings and community programs don't build a bureau credit file.** Only reported payments do:
  - Bilt's Credit Boost reports rent to Experian, Equifax and TransUnion.
  - Experian Boost counts rent, utilities, phone, internet, insurance (not health) and streaming.
- **They can still count as Bilt's own data.** The idea was judged with two channels:
  1. Rent paid through Bilt, reported by Credit Boost, builds the bureau history.
  2. Live Bilt activity (on-time rent, earning history, bookings) becomes Bilt's own alternative data for a starter line from its partner bank.

### Market
- About 19.4 million US postsecondary students in fall 2025: 16.2M undergraduates and 3.2M graduate students (National Student Clearinghouse). Flat in fall 2026.
- Plus 1.15 million international students.
- The CFPB finds almost 80% of people who become credit-visible do so before age 25, so college is the window.

### Round 4 results
Each tool got the same three ideas in its own random order. The numbers are guesses. Raw answers are in `research/judges-dec-11.md`.

| Idea | Antigravity: Bilt / Grand Prize | Codex: Bilt / Grand Prize | Average | Solo |
|---|---|---|---|---|
| **Before It's Gone** | 18-25% / 12-18% | 22% / 12% | **~22% / ~13.5%** | yes / yes |
| Bilt Student (all students) | 10-15% / 8-12% | 10% / 6% | ~11% / ~8% | borderline / borderline |
| Bilt Arrival (international only) | 8-12% / 10-14% | 12% / 6% | ~11% / ~9% | borderline / borderline |

**Expected prize value** (probability times prize, guesses only):

| Idea | Bilt track | Grand Prize | Total |
|---|---|---|---|
| Before It's Gone | 0.22 × $1,500 | 0.135 × $3,500 | ≈ **$800** |
| Bilt Student | 0.11 × $1,500 | 0.08 × $3,500 | ≈ $445 |
| Bilt Arrival | 0.11 × $1,500 | 0.09 × $3,500 | ≈ $480 |

**Why broadening didn't help**
- Both judges say it is broader but less end to end: "an underwriting deck with an MCP wrapper" (Codex).
- The market size helps Bilt's judging point 1 (a real member problem). It does nothing for point 2 (works end to end), and only partly helps point 3 (would Bilt build it).
- Codex's sharpest version of the student idea: "Bilt already has student renters and rent data; it lacks a transparent bridge from demonstrated rent reliability to a bank-partner credit product."

**Noise warning.** Bilt Arrival's Grand Prize estimate moved from about 12% to about 9% between rounds 3 and 4 with no change to the idea, so gaps of 3-4 points mean nothing. What is stable:
- Before It's Gone was ranked first for the Bilt track in all four rounds by both tools.
- Every student version scores lower because its core (the bank's credit decision) has to be simulated.

### Verdict
Build **Before It's Gone**. Keep the student idea as its closing "what Bilt could become" slide, using Codex's framing: "you already have student renters' rent data; here's the bridge to a starter line, and here are the APIs it needs."

If you still prefer a student project, build the narrowest version:
- Only for students already renting through Bilt.
- Real data in through the MCP.
- A transparent "rent reliability → starter limit" engine, labelled as the request to Bilt's bank.
- One real booking, and one real Checkout payment.

## 12. Launch plan and fair-lending check for the student idea (Fri ~11:10 PM)

**Agreed:** hotel bookings, community programs and student deals are a **retention program** for Bilt Card holders. They don't build credit scores, but they give students a reason to keep using Bilt. Bilt already runs member offers and Rent Day deals, so this extends something Bilt does today.

**Proposed:** launch only at large universities in the NYC / tri-state area, quietly leaving out smaller schools because of default risk, without saying that is the reason.

### Launching in the New York metro area first is fine
"Pilot at universities in the New York metropolitan area, where Bilt already has student housing partners, then expand" is a normal launch choice. Good reasons to give:
- Housing supply and partners are there (American Campus Communities).
- Students are concentrated, so marketing is cheaper.
- Hiring and recruiting stay close to Bilt HQ.

### Hiding a default-risk filter is not fine, and it would hurt the pitch
- **Earnest case.** In July 2025 Massachusetts settled with the student lender Earnest for $2.5M. The state alleged that using a school's cohort default rate and school rank in credit decisions hit Black and Hispanic applicants harder (disparate impact). Earnest had to stop using those variables, and also stop an automatic denial based on immigration status. Earnest denied wrongdoing.
- **What a CTO hears.** Picking schools as a hidden stand-in for default risk is the same pattern. Telling a CTO "it's a compliance issue but we won't make it obvious" invites the question "so you'd hide a fair-lending risk from regulators?"
- **What protects you instead:** manage risk per student, in the open:
  - low starting limits,
  - autopay required,
  - limit increases tied to the student's own on-time rent,
  - testing for disparate impact before launch,
  - plain reasons when someone is declined (adverse-action notices).
  These steps belong in the "would Bilt build it" answer.
- **"Large universities have staff who can manage the cards" isn't a credit control.** Universities don't service students' cards. If it meant international-student offices helping with I-20 paperwork, say exactly that.

**Pitch line to use:** "We launch in the New York metropolitan area, where Bilt already houses students. Every student is judged on their own rent history, never on which school they attend."

## 13. Bilt Campus: student value plus campus eatery deals (Fri ~11:15 PM)

### Tarun's addition
Deals at restaurants around universities, to bring students to partner venues in campus areas with limited food options (for example, Rutgers New Brunswick, which is inside the New York metro area).

### Rules check
- **Discounts are allowed.** Regulation Z § 1026.57 bans *tangible* items (gift cards, t-shirts) offered to get college students to apply for a card on campus or within 1,000 feet of it. Non-physical discounts and reward points are expressly not tangible items.
- **Under-21 applicants** need independent income or a cosigner (Reg Z § 1026.51). This is from memory, not re-checked tonight.
- **Leave bars out.** Many undergraduates are under 21, and promoting drinking to students looks bad in front of Bilt.

### Round 5 results
Each tool got the same three ideas in its own random order. The numbers are guesses.

| Idea | Antigravity: Bilt / Grand Prize | Codex: Bilt / Grand Prize | Average | Solo |
|---|---|---|---|---|
| **Before It's Gone** | 18-25% / 12-18% | 32% / 22% | **~27% / ~18.5%** | yes / yes |
| Bilt Campus | 12-17% / 15-22% | 18% / 12% | ~16% / ~15% | borderline / borderline |
| Student Credit Bridge (narrow) | 6-10% / 5-8% | 10% / 14% | ~9% / ~10% | yes / yes (as a demo) |

**Expected prize value** (guesses):

| Idea | Bilt track | Grand Prize | Total |
|---|---|---|---|
| Before It's Gone | 0.27 × $1,500 | 0.185 × $3,500 | ≈ **$1,050** |
| Bilt Campus | 0.16 × $1,500 | 0.15 × $3,500 | ≈ $765 |
| Student Credit Bridge | 0.09 × $1,500 | 0.10 × $3,500 | ≈ $485 |

The absolute numbers drift up from round to round. Only the order is meaningful: Before It's Gone has been first in all 5 rounds.

### Claims I checked
- **Codex said dining search and live availability aren't confirmed. That came from my prompt, which left them out.** mcp.bilt.com/docs lists "Search restaurants, check live availability, and book or cancel Resy, OpenTable and SevenRooms reservations". So the campus dining search is real. Still unverified: whether the search accepts any address (such as a campus) or only "near me". Check this in the first hour.
- **Both judges' main objection to Bilt Campus is the merchant side.** The MCP has no merchant tools, so the "eateries fill slow hours" half can only be a mock-up or a slide.

### Recommendation: Before It's Gone, told as a student's story
This combines the two at no extra build cost. The build is exactly Before It's Gone, which has the highest real end-to-end coverage. Only the demo changes:
1. **The persona is a student** near a New York metro campus. NYU is about a mile from Bilt HQ; Rutgers is the other example.
2. **The plan books real tables near campus** through the MCP's dining search.
3. **Closing slide 1:** campus eateries filling slow hours with Bilt students. This is the merchant side, Neighborhood OS, shown as a slide.
4. **Closing slide 2:** the student credit bridge. Rent history leads to a starter line from Bilt's bank, with the missing APIs listed. Launch in the New York metropolitan area, judging each student on their own rent history.

That keeps the Bilt-track score of Before It's Gone and adds most of Bilt Campus's Grand Prize story.

## 14. Correction: Neighborhood Concierge already does most of Before It's Gone (Fri ~11:25 PM)

### What Concierge already does
Tarun asked "doesn't Bilt Concierge already do this?" Bilt's FAQ says yes, mostly. Members can already ask Concierge to:
- explain earning and redeeming points,
- give Rent Day reward details and Elite Status information,
- explore partner merchants with member-only benefits,
- secure a dinner reservation and book a fitness class,
- make a rent payment and restock the pantry.

It also personalizes from membership details and past activity, and it is in beta for select members. Earlier rounds told the judges only "books reservations and fitness classes when asked", so the earlier scores for Before It's Gone were inflated.

### Round 6 results
The same three ideas, with Concierge's full feature list and the MCP's dining search included. The numbers are guesses. Raw answers are in `research/judges-dec-11.md`.

| Idea | Overlap with Concierge | Antigravity: Bilt / Grand Prize | Codex: Bilt / Grand Prize | Average |
|---|---|---|---|---|
| Before It's Gone | **high** (both) | 10-15% / 4-7% | 10% / 4% | ~11% / ~5% |
| Bilt Campus | medium (both) | 8-12% / 3-5% | 14% / 5% | ~12% / ~4.5% |
| Student Credit Bridge | **low** (both) | 12-18% / 7-12% | 5% / 2% | ~10% / ~6% |

**Expected prize values:** Before It's Gone about $357, Bilt Campus about $337, Student Credit Bridge about $360. That's a three-way tie within noise.

### What changed
- Before It's Gone's lead is gone. Its only new parts are being proactive and ranking value by deadline. A CTO could fairly call that "a prompt and a cron job inside Concierge" (Antigravity).
- The two judges split hard on the Credit Bridge. Antigravity rates it the most original, because Bilt's brief asks for "a product that doesn't exist yet". Codex says its core is regulated and simulated.
- Bilt Campus sits in the middle. It works for real end to end, and it adds a campus activation loop that Concierge lacks.

### Recommendation: Bilt Student = Bilt Campus as the working base + Credit Bridge as one screen
- **Real end to end (the Bilt Campus flow):**
  - a student signs in,
  - the app reads their Bilt value,
  - it searches restaurants near campus with live availability,
  - it books one after Approve,
  - it sells one prepaid student deal through Checkout.
  This covers Bilt's judging point 2 ("works end to end").
- **New, with low Concierge overlap (the Credit Bridge screen):**
  - the same signed-in data (rent history, autopay) feeds a transparent "rent reliability → starter limit" engine,
  - it shows reasons and a path to increases,
  - it is labelled as the request Bilt would send its bank.
  This covers "a product that doesn't exist yet" and the missing-APIs bonus.
- **Scope rule:**
  - Campus flow working by Saturday noon.
  - The Bridge screen Saturday afternoon (about 3-4 hours).
  - If behind, the Bridge becomes the closing slide.
- **Launch line:** New York metropolitan area. Each student is judged on their own rent history. Bars are left out.

This hybrid itself has not been judged by the CLIs.
