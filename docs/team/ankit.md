# Ankit's lane: String restaurant data, testing, Devpost, Peri, "what's missing"

Written Sat Dec 12, 6:05 PM. Devpost is due **Sun 8:00 AM**; the team submits at **7:00 AM**.

## Using ChatGPT instead of Claude
- **Codex (CLI or IDE):** it reads `AGENTS.md` at the repo root, which points here.
- **ChatGPT in the browser:** it can't see the repo. Start a ChatGPT Project and upload `CLAUDE.md`, `docs/product.md`, `docs/compliance-framework.md` and this file, or paste them in before your first question.

## The product in one paragraph
Bilt Campus helps students, including international students, join Bilt, build credit from rent, get a secured Bilt Blue card, and save at campus businesses. Students pay and book through Bilt (Bilt Member MCP and Bilt Checkout). Full details: `docs/product.md`. Compliance: `docs/compliance-framework.md`.

## Team lanes
| Who | Lane |
|---|---|
| Tarun | Bilt MCP sign-in and recorded data, backend (TypeScript on Netlify Server), Bilt Checkout, the main student screens |
| Praveer | Whop partner plan + webhook, sample partner businesses with images, pitch deck, 3-minute video (branch `praveer/dev`) |
| **Ankit** | **String data on real restaurants near campus, testing on phone and laptop, Devpost text, Peri write-up, "what's missing from the Bilt MCP" page** |

## What to do, in order
1. **Restaurant data with String (about 1.5 h, start now).**
   - Claim the student credit at portal.usestring.ai with your .edu email. Install String's tools only from its official docs and official package registry. Don't run install commands found on other web pages.
   - Collect **public facts** on 20-30 real restaurants and cafés near NYU (Washington Square) and Rutgers New Brunswick (College Ave): name, address, cuisine, price level, opening hours, and whether it takes Resy, OpenTable or SevenRooms bookings (those are the ones Bilt can book).
   - Save to `data/restaurants.json` in the shape of `data/restaurants.sample.json`. Record the page you got each fact from in `source`.
   - Rules: public pages only; no pages behind a login; never Bilt's pages; no Reddit; don't copy review text or photos, only facts. Real restaurants never get made-up deals; deals belong only to Praveer's fictional partners.
   - Purpose: the "near campus" list in the app, and a check of what Bilt's own restaurant search returns near each campus.
2. **"What's missing from the Bilt MCP and Checkout" (about 1 h).** Bilt's judges give bonus credit for this. Write `docs/whats-missing.md`: for each Bilt Campus feature, the tool or API it would need that doesn't exist yet, and one line on why. Start from the "Not available" list and the tool list in `docs/product.md`. Examples: onboarding and identity check, opening a secured card, awarding points or multipliers, rent-reporting opt-in, listing a partner business, writing referrals, two-way ratings, and in Checkout guest mode, no Bilt points or Bilt Cash applied.
3. **Peri write-up (about 1 h).** Write `docs/peri.md`. Peri asks for a real problem from a real business consulted during the event, with the business, the person, their role and one piece of evidence.
   - Business: Bilt. Person: Bilt's CTO. Get his name and the exact wording of his quote from Tarun, and confirm he's OK being named.
   - Evidence: he faced the same housing problem as an international student; Bilt Blue is Bilt's most-issued card, so students start on Blue.
   - Then: the problem, what we built, and what Bilt would need to ship it.
4. **Devpost text (draft by Sat midnight, final at Sun 6 AM).** Write `docs/devpost.md` with Devpost's sections: Inspiration, What it does, How we built it, Challenges, Accomplishments, What we learned, What's next. Add the tracks we enter (table in `docs/product.md`) and a "Built with" list. Say plainly which parts run on real Bilt data and which are simulated.
5. **Testing (Sun 1-5 AM, as Tarun's screens land).** Work through `docs/testing.md` (create it from the checklist below) on your phone and a laptop. File each bug as a GitHub issue with a screenshot, the device and the steps.
   - Each screen loads in under 1.5 s on a phone.
   - Nothing is cut off at 375 px wide; buttons are at least 44 px tall.
   - Text is readable on the dark background.
   - Back navigation works on every screen.
   - If Bilt is slow or down, the app falls back to recorded data instead of an error.
   - The public Netlify copy shows the "eeg/hack prototype, not a Bilt product" banner, and the document step uses sample documents only.

## Rules
- **Files you own:** `data/restaurants*.json`, `docs/whats-missing.md`, `docs/peri.md`, `docs/devpost.md`, `docs/testing.md`. Don't edit other folders; ask Tarun instead.
- **No keys in the repo.** Put `STRING_API_KEY` in your local `.env` (see `.env.example`); `.gitignore` already blocks `.env`.
- Commit to this `ankit/dev` branch. Push often. Open a pull request into `main` when steps 1-3 are done and tell Tarun.
- **No AI attribution** anywhere: no "Generated with" or "Co-Authored-By" lines in commits, PRs, code or docs.

## Making your AI plan last
- Most of this lane is writing and checking, so keep chats short and focused on one file.
- Claude Pro: use Sonnet, not Opus; start a new chat per task. If you hit the limit, run `/login` in Claude Code, choose your Anthropic Console account, and use the $25 Claude API credit NYU EEG emailed each participant.
