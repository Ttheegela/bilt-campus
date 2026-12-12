# Whop: the Campus Partner plan

A campus business pays for a monthly "Bilt Campus Partner" plan on Whop. When its membership turns on or off, Whop calls our webhook and that partner's deal appears in, or leaves, the students' deal feed.

## Files
| File | What it is |
|---|---|
| `webhook.ts` | `onWhopEvent(rawBody, headers)`: returns the partner's `PartnerDeal` (with `active`), or `null` |
| `verify.ts` | Whop signature check (Standard Webhooks, HMAC-SHA256), no dependencies |
| `types.ts` | `PartnerDeal` and the Whop payload types |
| `webhook.test.ts` | 25 tests, including Whop's published signature test vector |
| `fixtures/membership-activated.json` | A sample event in Whop's v1 format |

Partners live in `data/partners.json`; images in `public/partners/<id>.webp`.

## Mounting it (main server)
```ts
import { onWhopEvent, WhopWebhookError } from "./whop/webhook.ts";

// POST /api/whop/webhook. Pass the RAW body: parsing it first breaks the signature.
const raw = await request.text();
try {
  const deal = await onWhopEvent(raw, Object.fromEntries(request.headers));
  if (deal) { /* upsert by deal.id; show it only while deal.active is true */ }
  return new Response(null, { status: 200 }); // Whop wants a 2xx within 5 seconds
} catch (err) {
  if (err instanceof WhopWebhookError) return new Response(err.message, { status: 401 });
  throw err;
}
```

## How it decides
1. Rejects the request unless the signature matches `WHOP_WEBHOOK_SECRET` and the timestamp is within 5 minutes.
2. Reads only `membership.activated` and `membership.updated`. Whop has no "deactivated" event; ending a membership arrives as `membership.updated`.
3. If `WHOP_PRODUCT_ID` is set, ignores other products.
4. Finds the partner from the membership's `metadata.partnerId`.
5. `active` is true for `active`, `trialing` and `past_due` (Whop is still retrying payment), and false for `canceled`, `expired`, `completed`, `unresolved` and `scheduled`.

## Environment
| Variable | Value |
|---|---|
| `WHOP_WEBHOOK_SECRET` | The webhook's secret from Whop (starts with `ws_`). Use it exactly as shown: don't strip the prefix or base64-encode it. |
| `WHOP_PRODUCT_ID` | Optional. The Campus Partner product id (`prod_...`). |
| `WHOP_API_KEY` | Only for creating checkout links from code. |

## Setting it up in Whop
Use the sandbox first: sandbox.whop.com (API: `https://sandbox-api.whop.com/api/v1`). It shares nothing with production.
1. Create the product **Bilt Campus Partner** and a monthly plan.
2. For each partner, create a **checkout configuration** for that plan with `"metadata": { "partnerId": "<id from data/partners.json>" }`. Whop copies the metadata onto the membership; that's how the webhook knows which business paid.
3. In the developer dashboard, create a webhook for `membership.activated` and `membership.updated` pointing at `https://<deployed site>/api/whop/webhook`. Whop rejects localhost, so use the Netlify URL, or a tunnel such as ngrok for local testing. Copy its secret into `.env`.
4. Use Whop's "send test webhook" to check delivery.

Source: docs.whop.com (webhooks guide, membership events, checkout configurations, sandbox), read Dec 12, 2026.

## Tests
```bash
node --test whop/
```
Needs Node 23.6 or newer, which runs TypeScript directly with no build step.
