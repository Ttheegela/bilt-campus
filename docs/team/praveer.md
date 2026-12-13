# Praveer's lane: Whop for partner businesses, sample partners, pitch deck and video

Written Sat Dec 12, 5:40 PM. Devpost is due **Sun 8:00 AM**; the team submits at **7:00 AM**.

## The product in one paragraph
Bilt Campus helps students, including international students, join Bilt, build credit from rent, get a secured Bilt Blue card, and save at campus businesses. Students pay and book through Bilt (Bilt Member MCP and Bilt Checkout). **Your piece is the business side:** a campus café or shop pays for a "Campus Partner" plan on Whop, and its deal shows up in the students' deal feed. That paid plan is the "way to make money" the Whop track asks for, and it keeps Whop off the student checkout so the Bilt pitch stays clean.

## Team lanes
| Who | Lane |
|---|---|
| Tarun | Bilt MCP sign-in and recorded data, backend (TypeScript on Netlify Server), Bilt Checkout, the main student screens |
| **Praveer** | **Whop partner plan + webhook, 8-12 sample partner businesses with images, pitch deck (incl. compliance slide), 3-minute video** |
| Ankit | String data on real restaurants near NYU and Rutgers, Devpost text, Peri write-up, "what's missing from the Bilt MCP" page (branch `ankit/dev`) |
| Prateek | UI/UX testing on phone and laptop, bug issues with the `ui-ux` label (branch `prateek/dev`) |

## What to build, in order
1. **Whop setup (about 1 h).** Claim the student credit at edu.whop.com/students with your .edu email. Create a company, a product "Bilt Campus Partner" and a monthly plan. Use Whop's test or sandbox mode if it has one. Read docs.whop.com for the current API; don't trust memory or old blog posts.
2. **Webhook handler (about 1.5 h).** In `whop/webhook.ts`, export one function the main server will mount at `POST /api/whop/webhook`:
   ```ts
   export async function onWhopEvent(rawBody: string, headers: Record<string, string>): Promise<PartnerDeal | null>
   ```
   - Verify Whop's webhook signature first. Reject anything unsigned.
   - When a partner's membership becomes active (check docs.whop.com for the exact event name), return that partner's `PartnerDeal` with `active: true`. When it ends, return it with `active: false`. Return `null` for other events.
   - `PartnerDeal` is the shape in `data/partners.sample.json`. Put the type in `whop/types.ts`.
   - Add one small test that feeds a saved sample event (signature check skipped in the test) and checks the returned deal.
3. **Sample partners (about 1.5 h).** Fill `data/partners.json` with 8-12 **made-up** businesses: about half near NYU (Washington Square) and half near Rutgers New Brunswick (College Ave). Cafés, food, groceries, laundry, phone repair, a gym.
   - Names must be fictional. Search each name first so it isn't a real business nearby.
   - No bars or alcohol deals; many students are under 21.
   - One generated image per business in `public/partners/<id>.webp`, under 200 KB, no real logos, no real people's faces.
   - Every card in the app will show "Sample partner". Fake deals under real restaurant names would misrepresent those restaurants; real restaurants appear only through Bilt's own reservation search in Tarun's lane.
4. **Pitch deck (about 2 h, start after 9 PM).** 5-7 slides. Must include:
   - The student problem (Bilt's CTO faced the same housing problem as an international student; get his OK before naming him).
   - The flow: join with passport + I-20, rent builds credit, secured Bilt Blue card, campus deals, Uber-style two-way housing ratings.
   - **Compliance slide:** the five features down the side, "rule → how we comply" across. Source: `docs/compliance-framework.md`.
   - Card ladder: students start on Bilt Blue, Bilt's most-issued card (CTO, Sat Dec 12), and can move up to Obsidian or Palladium if eligible and willing to pay the annual fee, through an upgrade option in the app.
   - Business model: Bilt Checkout for students, Whop Campus Partner plan for businesses.
5. **3-minute video (Sun 4-6:30 AM, with Tarun).** Record once Tarun's screens are stable. Lead with what really runs on Bilt, and say plainly which parts are simulated.

## Rules
- **Files you own:** `whop/`, `data/partners*.json`, `public/partners/`, `docs/pitch/`. Don't edit other folders; ask Tarun instead.
- **No keys in the repo.** Put `WHOP_API_KEY` and `WHOP_WEBHOOK_SECRET` in your local `.env` (see `.env.example`); `.gitignore` already blocks `.env`.
- Commit to this `praveer/dev` branch. When steps 1-3 work, open a pull request into `main` and tell Tarun.
- **No AI attribution** anywhere: no "Generated with" or "Co-Authored-By" lines in commits, PRs, code or docs.

## Making Claude Pro last
- Use Sonnet, not Opus. Start a new chat per task. Don't paste the whole repo into a chat.
- Point Claude at this file and the one folder you're working in.
- If you hit the Pro limit: in Claude Code run `/login` and choose your Anthropic Console account, then use the $25 Claude API credit NYU EEG emailed each participant.

## Added Sat 6:40 PM: the database lane
Tarun moved the database layer to you. It comes **before** the pitch deck. Read `docs/team/praveer-database.md` and start with its Step 0.
