# Onboarding walk-through at 390 px

Final run Sun Dec 13 2026, about 02:00 ET. It ran against the web build of main at `c76ccb6` (merged into `qa/tests`),
served by a local `netlify dev` in recorded Bilt mode. Viewport 390x844 at 2x, touch on. The concierge used a stub
model (`.env` has no Anthropic key), so its answer reads "Stub answer for load testing."

The walks are scripted (`scripts/qa-walk.mjs`, Playwright with a local Chromium), so they can be repeated.
Screenshots are in `docs/qa/screens/` and the logs are `walk-us.log` and `walk-f1.log`. An earlier run on `bc48b98`
found BUG-12 and BUG-14 and the findings below; main fixed them in `c76ccb6`, and this run confirms the fixes.

## Walks

**U.S. student, under 21** (`us-*`, 20 screens): Explore signed out, then the welcome screen and privacy notice. Name
and school search ("Rutgers"), status ("U.S. driver's license or passport"), the sample license, verified. Then a
$200 deposit. "Review application" stays disabled until an ability-to-pay box is ticked (checked:
`aria-disabled=true`). Tick "own income or savings", review, pledge, **approved** at a $200 limit. After that: Explore
signed in, Campus deals, Home and rent, Points, Wallet, a concierge question and answer, Wallet "Your data", **Delete
my data** (confirm dialog). The app lands on signed-out Explore, and `GET /api/me` returns 401.

**F-1 international student** (`f1-*`, 20 screens): the same path with "Passport and I-20 or DS-2019", the F-1 sample
(passport and I-20), and a $500 deposit with income ticked. **Approved** ($500 limit), then the same screens and the
same delete.

**Dead-button scan**: signed in with an approved card, I clicked every button on Explore, Home and rent, Campus deals,
Points and Wallet (42 buttons). Each one changed the URL or the screen text, or sent a request. **No dead buttons.**
I skipped "Delete my data" and "Open my card"; the walks cover them.

The decline path ("Not approved yet", then "Fix and try again") can't be reached from the UI any more, because Review
stays disabled without ability to pay. It's covered by the API tests in `server/qa-api.test.ts`.

## Bugs from the walks (also in `bugs.md`)

| ID | What | Status |
|---|---|---|
| BUG-12 | After "Delete my data", Explore kept showing "Curated for you, Jordan" with documents and card marked Done (stale client cache). | fixed in `c76ccb6`; `us-20` and `f1-20` now show signed-out Explore |
| BUG-13 | Every deep link (`/join`, `/deals`, `/concierge`, `/shared/<token>`, `/restaurant/<id>`) returns 404 under `netlify dev`; only `/` loads. The shared `:8888` server does the same. If a deploy behaves the same, invite links and Rental Passport share links are broken. | dev-only: the developer reports deploys honor the redirects; not re-checked by QA (production is off-limits) |
| BUG-14 | Signed-out Explore showed "Couldn't load your Bilt data. Retry" to every new visitor. | fixed in `c76ccb6`; no `/api/bilt/home` call and no error card when signed out |

## Confusing screens

Found on `bc48b98`. The first five are fixed in `c76ccb6`; the rest are still open.

1. Fixed. The deposit step let a student walk into a decline: Review was enabled with no ability-to-pay box ticked.
2. Fixed. The decline screen had no close button. It has one now, and the reason still ends with "(Reg Z 1026.51(b))"
   after the plain-words explanation, which is fine.
3. Fixed. "Fix and try again" cleared the pledge checkbox, though the consent was still active.
4. Fixed. J-1 students were told to bring an I-20. The label is now "Passport and I-20 or DS-2019".
5. Fixed. "Bilt Checkout staging" wording on Deals.
6. Open. **"Why you're approved" lists rent history** (`us-11`, `f1-11`): "8 on-time rent payments on the demo Bilt
   account" reads as a reason for the card, though the student never paid that rent.
7. Open. **Every student sees the same demo Bilt account** (`*-13` to `*-16`): 3.9k pts, Blue Tier, Bilt Cash, 8 rent
   months. This is intentional for the demo, but it reads as the student's own money; the "demo Bilt account" wording
   should also appear on Points and Home.
8. Open. **The privacy notice says it keeps "status"** (`*-03`) without saying that means which documents you use, so
   an F-1 student may read it as storing immigration status.
9. Open. **"Path to unsecured" never moves** (`*-16`): it counts 6 card payments, but card payments aren't tracked.
10. Open. **Review screen jargon** (`*-10`): "pledge", "graduate to unsecured" and "Obsidian or Palladium" are
    unexplained at the step where the student consents.
11. Open. **The sample documents say "ANNA SAMPLE"** while the student typed another name (`f1-05`, `f1-07`). A
    one-line "sample holder, not you" would stop the question.

## Console and network

- Signed out, each page load sends one request to `/api/me` that returns 401, and the browser logs it as a console
  error. This is expected noise.
- No 5xx and no page errors in either walk.

## Not covered

- **Google sign-in** (new user, returning user, sign out, two users in two tabs): it wasn't on main during this run,
  and it needs Tarun's Google sign-in, which QA doesn't do. The cookie-level version of "two users never see each
  other's data" is covered by `server/qa-api.test.ts` ("two students: each sees only their own...").
- The phone build (Expo Go), and the real concierge model (no key in `.env`).
