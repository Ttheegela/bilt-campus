# Bilt Campus (eeg/hack @ Bilt, Dec 11-13, 2026)

Read before working:
- `docs/product.md`: the product, tracks, what's real vs simulated, the Bilt MCP tools, credits.
- `docs/compliance-framework.md`: the rule for each feature and how the product complies.
- `docs/team/<your-name>.md`: your lane, the files you own, and the order to work in.
- `docs/ideas-v3.md` and `docs/research/`: how the idea was chosen (background only).

Rules for everyone:
- Devpost is due Sun 8:00 AM; the team submits at 7:00 AM. Cut scope before missing that.
- TypeScript, deployed on Netlify with Netlify Server.
- Edit only the files your lane owns. Shared data formats live in `data/*.sample.json`.
- Never commit keys. Secrets go in `.env` (see `.env.example`).
- Business names in partner data are fictional. Screens mark them with one "Partner examples" line, and every screen ends with "Concept by eeg/hack team, not affiliated with Bilt". Real restaurants appear only through Bilt's own search.
- No AI attribution anywhere: no "Generated with" or "Co-Authored-By" lines in commits, PRs, code or docs.
