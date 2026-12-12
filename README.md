# Bilt Campus

Bilt for students, including international students: join with a passport and I-20, build credit from rent, get a secured Bilt Blue card on day one, save at campus businesses, and carry a Rental Passport you own. Built at eeg/hack @ Bilt, Dec 2026, on the live Bilt Member MCP and Bilt Checkout.

**eeg/hack prototype, not a Bilt product.** Real vs simulated: `docs/product.md`. Data, privacy and judge Q&A: `docs/architecture.md`. Compliance: `docs/compliance-framework.md`.

## Stack
Expo (React Native, Expo Router) app · Hono API on Netlify Server · Netlify Database (Postgres) · Bilt Member MCP · Bilt Checkout · Whop webhook · Anthropic API (concierge) · Langfuse tracing.

## Run it
Needs Node 24 and the Netlify CLI 27.17+.

```bash
npm install
```

```bash
cp .env.example .env   # then fill DATA_ENCRYPTION_KEY and SESSION_SECRET with `openssl rand -base64 32`
```

```bash
npx expo export -p web && npx netlify-cli@latest dev
```

```bash
npx netlify-cli@latest database migrations apply
```

Phone (Expo Go), with the server above running:

```bash
EXPO_PUBLIC_API_URL=http://<your-mac-ip>:8888 npx expo start --lan
```

Live Bilt data (laptop only): set `BILT_MODE=live`, then sign in once with `node --env-file=.env scripts/bilt-latency.ts`. Live data is served only to the laptop and Tailscale devices.

## Tests
```bash
npm test
```
Unit tests plus API tests against an in-memory Postgres with the real migrations. CI runs them on every branch every 10 minutes (Issue #1).

## Layout
| Path | What |
|---|---|
| `src/app/` | Screens (Expo Router) |
| `server/` | API routes, card rules, Bilt client, concierge, Checkout |
| `netlify/server/index.ts` | Netlify Server entry |
| `netlify/database/migrations/` | Schema |
| `fixtures/` | Scrubbed Bilt recordings for the public demo |
| `whop/`, `data/partners.json`, `public/partners/` | Whop Campus Partner plan and sample partners (Praveer) |
