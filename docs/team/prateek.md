# Prateek's lane: UI/UX testing, so every screen is demo-ready

Written Sat Dec 12, 8 PM. Devpost is due **Sun 8:00 AM**; the team submits at **7:00 AM**. The video is recorded Sun 4-6:30 AM, so the app must be bug-free by **Sun 4 AM**.

## The product in one paragraph
Bilt Campus helps students, including international students, join Bilt with a passport and I-20 instead of an SSN, build credit from rent, get a secured Bilt Blue card on day one, save at campus businesses, and carry a Rental Passport they own. Students pay and book through Bilt (Bilt Member MCP and Bilt Checkout). Full details: `docs/product.md`. Compliance: `docs/compliance-framework.md`. Architecture and privacy: `docs/architecture.md`.

## Team lanes
| Who | Lane |
|---|---|
| Tarun | Bilt MCP and recorded data, backend (TypeScript on Netlify Server), Bilt Checkout, all app screens in `src/` |
| Praveer | Whop partner plan + webhook, sample partners, data layer (migrations, retention, seed), pitch deck, 3-minute video (branch `praveer/dev`) |
| Ankit | String restaurant data, Devpost text, Peri write-up, "what's missing from the Bilt MCP" page (branch `ankit/dev`) |
| **Prateek** | **UI/UX testing on phone and laptop: find every visual, flow and copy problem, file it, re-test the fix (branch `prateek/dev`)** |

## Why your lane matters
We enter **Best UI/UX** ("most polished, intuitive experience", judged by Vert's co-founder and CTO), and the Bilt judges score "how much works end to end". The app copies the logged-in Bilt web app (bilt.com): near-white background, near-black text, gray secondary text, white outlined cards with 24 px corners, light gray pill buttons and a near-black primary pill, a real street map header with pill chips, a bottom sheet with a drag handle, sideways carousels of tall rounded cards, and a floating white pill tab bar (Explore, Home, Deals, Points, Wallet) with a black round concierge button. Open bilt.com next to it when in doubt. Anything that breaks that feel, or any flow that dead-ends, costs points.

## Where to test
- **Public site (start here):** https://bilt-campus.netlify.app. Recorded Bilt data, the "eeg/hack prototype, not a Bilt product" banner, real database. Use a phone browser and a laptop browser at 375 px wide (Chrome DevTools > device toolbar > iPhone SE / iPhone 15).
- **Native app on an iPhone (Expo Go):** ask Tarun for the current `exp://...` link when you're on the same Wi-Fi as his Mac. This is what the video shows, so test it once it's available.
- **Never** screenshot Tarun's laptop in live mode: it shows his real Bilt account. Screenshots for issues come from the public site or Expo Go on your own phone.

## What to do, in order
1. **First full pass on the public site (by Sat 11 PM).** Walk every flow below on a phone-sized screen. File one GitHub issue per problem (format below).
2. **Phone pass in Expo Go (as soon as Tarun shares the link).** Same flows. Note anything that differs from the web version.
3. **Re-test fixes (rolling, until Sun 3 AM).** When an issue you filed is closed, re-test it on the public site after the next deploy and reopen it with a comment if it isn't fixed.
4. **Final regression (Sun 3-4 AM).** One clean run of every flow, top to bottom, on the phone. Write the result in `docs/testing.md` (pass/fail per flow, device, time). Tell Tarun when it's green so recording can start.

## Flows to test
| # | Flow | Steps | What "good" looks like |
|---|---|---|---|
| 1 | Explore | Open the site | Real street map of the campus with chips (points, calendar, Near NYU), banner on top, skeletons then data, carousels scroll sideways, tab bar never covers content |
| 2 | International student onboarding | Explore > Join Bilt as a student > Get started > tick the privacy notice > Continue > first name + search "nyu" and pick New York University > "Passport and I-20" > Check documents (sample preselected) > $500 deposit + own income > Review > tick pledge > Open my card | "Your card is ready" with "$500 limit = your $500 deposit" and reasons. School search covers any U.S. college (OpenStreetMap, type two letters); any school can be picked. A school away from NYU and Rutgers–New Brunswick (try Columbia) gets its own map and nearby Bilt restaurants, with "No sample partners near <school> yet"; no "Not a student" or "I have a Bilt account" choices |
| 3 | Ability to pay | Same as flow 2, but on the deposit step leave both boxes unticked | "Review application" stays disabled until "own income or savings" or "a cosigner aged 21 or older" is ticked; ticking either then approves |
| 4 | No pledge | Review step without ticking the pledge | "Open my card" stays disabled until the pledge is ticked |
| 5 | Deals | Deals tab, switch NYU / Rutgers, open a restaurant | Partner deals say "Sample partner"; restaurant shows table times; tapping a time opens Bilt's booking page |
| 6 | Checkout | Deals > Buy with Bilt > pay with a staging test card on Bilt's page > return | Back on Deals showing "Paid". Staging only, no real money |
| 7 | Rent and credit | Home tab > My rent: tap "Report my rent", then "Reported months and disputes" | Credit score, on-time months, payment history; reporting stays on after leaving and returning |
| 8 | Wallet | Wallet tab after onboarding | Card art with "Default" pill, credit limit with reasons, path to unsecured, ladder (Blue / Obsidian / Palladium), current balance, "Delete my data" |
| 9 | Rental Passport | Home tab > Rental Passport: dispute an item, create a share link, open it in a private window, revoke it | Disputed item shows a flag; the shared page shows first name and rent facts only (never status or country); after revoke the link says it expired |
| 10 | Referral and rating | Points tab > Refer: get a referral code; Points tab > Rate: rate a property manager | Code like `ANNA-1A2B3C`; rating needs both yes/no answers |
| 11 | Concierge | Black round bell button > tap a suggestion and type a question | Answer in a few seconds, short and plain; it never asks for personal details. Test on the public site: in Expo Go on the laptop's Wi-Fi it says "unavailable" (known: Netlify's AI Gateway only runs on the deployed site) |
| 12 | Delete my data | Wallet tab > Delete my data > confirm | Back to "Join as a student"; signing up again starts fresh |
| 13 | Back navigation | Every screen | Back button or gesture always works; no dead ends |

## Checklist for every screen
- Loads in under 1.5 s on a phone; shows gray placeholders, never a blank screen, while data loads.
- Nothing cut off or overlapping at 375 px wide; long names wrap or truncate cleanly.
- Every button and chip is at least 44 px tall and easy to hit with a thumb.
- Text is readable on the light background (near-black or gray on white); white text only on photos, never gray-on-gray.
- Same spacing, corner radius and font weights as the rest of the app; no stray default styles.
- Copy is plain, short and consistent ("Bilt Blue", "Rental Passport", "Sample partner"); no typos, no jargon, no "AI" claims.
- Errors are friendly and tell the student what to do next; no raw error codes.
- The public site always shows the prototype banner, and the document step shows sample documents only, with no upload field.

## How to file an issue
- `gh issue create -R Ttheegela/bilt-campus --label ui-ux --assignee Ttheegela`, or the GitHub web UI with the `ui-ux` label.
- Title: `[screen] what's wrong`, for example `[Onboarding step 3] Verify button hidden behind keyboard on iPhone SE`.
- Body: device and browser (or Expo Go), steps, expected, actual, a screenshot, and severity:
  - **P0**: blocks a flow or breaks the demo.
  - **P1**: looks broken or confusing.
  - **P2**: polish.
- One problem per issue. Search open issues first to avoid duplicates.

## Rules
- **Files you own:** `docs/testing.md` (create it), `docs/ux-review.md` (optional: a short list of polish ideas ranked by impact). Don't edit `src/` or other folders; file an issue and Tarun's build session fixes it. If a fix is tiny and obvious (a typo), say so in the issue.
- Commit to the `prateek/dev` branch. Push often; team CI tests it every 10 minutes (Issue #1).
- **No keys or personal data** in issues, screenshots or commits. Never screenshot tokens, `.env`, or Tarun's live Bilt data.
- **No AI attribution** anywhere: no "Generated with" or "Co-Authored-By" lines in commits, PRs, issues, code or docs.
