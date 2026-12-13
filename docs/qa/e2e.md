# Onboarding walk-through at 390 px

Run Sun Dec 13 2026, around 00:50-01:10 ET, against the web build of main at `bc48b98` (merged into `qa/tests`), served
by a local `netlify dev` in recorded Bilt mode. Viewport 390x844 at 2x, touch on. The concierge used a stub model
(there's no Anthropic key in `.env`), so its answer reads "Stub answer for load testing." The walks were scripted
with Playwright driving a local Chromium, so they can be repeated, and screenshots are in `docs/qa/screens/`.

## Walks

**U.S. student, under 21** (`us-*`): Explore signed out, welcome, privacy notice, name and school search ("Rutgers"),
status ("U.S. driver's license or passport"), sample license, verified. Then a $200 deposit with neither ability-to-pay
box ticked, review, pledge, and **declined** with the Reg Z under-21 reason. Then "Fix and try again", tick "own income
or savings", re-tick the pledge, and **approved** at a $200 limit. After that: Explore signed in, Campus deals, Home and
rent, Points, Wallet, concierge question and answer, Wallet "Your data", **Delete my data** (confirm dialog), and back
on Explore. `GET /api/me` returns 401 after the delete.

**F-1 international student** (`f1-*`): the same path with "Passport and I-20", the F-1 sample (passport and I-20),
a $500 deposit with income ticked, approved first time ($500 limit), then the same screens and the same delete.

**Dead-button scan**: signed in with an approved card, I clicked every button on Explore, Home and rent, Campus deals,
Points and Wallet: 42 buttons. Each one changed the URL or the screen text, or sent a request. **No dead buttons.**
("Delete my data" and "Open my card" were skipped here; the walks cover them.)

## Bugs found here (also in `bugs.md`)

| ID | What | Screens |
|---|---|---|
| BUG-12 | After "Delete my data", Explore still shows "Curated for you, Jordan" with documents and card marked Done. The server side is fine (`/api/me` returns 401). `useApi` keeps stale `data` when a request fails, and the Explore tab stays mounted. | `us-23`, `f1-20` |
| BUG-13 | Every deep link (`/join`, `/deals`, `/concierge`, `/shared/<token>`, `/restaurant/<id>`) returns 404 under `netlify dev`. Only `/` works, so the walks navigate by tab. If a deploy behaves the same, invite links and Rental Passport share links are broken. Needs a check on a deploy preview. | (no screen: HTTP 404) |
| BUG-14 | Signed-out Explore shows "Couldn't load your Bilt data. Retry" to every new visitor, because `/api/bilt/home` returns 401 signed out since 2427a6e. Retry can't succeed. | `us-01b` |

## Confusing screens

I checked these against the screenshots. Most important first.

1. **Deposit step lets you walk into a decline** (`us-09` to `us-11`). "Review application" is enabled with neither
   ability-to-pay box ticked, though the screen says "tick at least one".
2. **Decline screen has no way back** (`us-11`). There's no back or close button, only "Fix and try again", and the
   reason cites "Reg Z 1026.51(b)" with no plain-words gloss.
3. **"Fix and try again" clears the pledge** (`us-13`). The student has to tick "I agree to pledge my deposit" again,
   though the consent is still active on the server.
4. **"Why this limit" lists rent history** (`us-14`, `f1-11`). "8 on-time rent payments on the demo Bilt account"
   reads as a reason for the limit, but the limit is just the deposit, and the student never paid that rent.
5. **Every student sees the same demo Bilt account** (`us-16` to `us-19`, `f1-13` to `f1-16`): 3.9k pts, Blue Tier,
   Bilt Cash, 8 rent months. This is intentional for the demo, but it reads as the student's own money. The
   "demo Bilt account" wording helps; repeat it on Points and Home.
6. **J-1 students hold a DS-2019, not an I-20** (`us-02`, `f1-02`, `f1-06`). Copy says "F-1 or J-1: your passport
   and I-20".
7. **The privacy notice says the app keeps your "status"** (`us-03`, `f1-03`) without saying it means which documents
   you use. An F-1 student may read it as storing immigration status.
8. **Deals says "Bilt Checkout staging: test cards only"** (`us-16`, `f1-13`). "Staging" is developer wording; "Demo
   checkout: test cards only, no real money" says the same thing.
9. **"Path to unsecured" never moves** (`us-19`, `f1-16`). It counts 6 card payments, but card payments aren't tracked,
   so the bar can't progress.
10. **Review screen jargon** (`us-10`, `f1-10`): "pledge", "graduate to unsecured" and "Obsidian or Palladium" are
    unexplained at the step where the student consents.
11. **The sample documents say "ANNA SAMPLE"** while the student typed another name (`f1-05`, `f1-08`). Fine for a
    demo, but a one-line "sample holder, not you" would stop the question.

## Console and network

- Signed out, every page load makes two requests that return 401 (`/api/me`, `/api/bilt/home`), and the browser logs
  them as console errors. This is expected, but it's noise for anyone watching the console during the demo.
- No other errors, no 5xx, and no page errors in either walk.

## Not covered

- **Google sign-in** (new user, returning user, sign out, two users in two tabs): not on main yet when I ran this,
  and it needs Tarun's Google account, which QA doesn't sign in with. The cookie-level version of "two users never
  see each other's data" is covered by `server/qa-api.test.ts` ("two students: each sees only their own...").
- The phone build (Expo Go) and the real concierge model.
