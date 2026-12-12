// Whop webhook handler for the "Bilt Campus Partner" plan.
//
// The main server mounts this at POST /api/whop/webhook and passes the raw body:
//
//   const deal = await onWhopEvent(await request.text(), Object.fromEntries(request.headers));
//   // deal === null: nothing to change. Otherwise: show or hide that partner's deal.
//   // Respond 2xx quickly (Whop's limit is 5 seconds). If it throws WhopWebhookError,
//   // respond 401 and don't change anything.
//
// How a payment maps to a partner: the partner's checkout link is a Whop checkout
// configuration created with metadata { "partnerId": "<PartnerDeal id>" }. Whop copies
// that metadata onto the membership, and this handler reads it back.
//
// Whop sends membership.activated when a membership starts, and membership.updated
// when it activates or deactivates (there is no "deactivated" event), so the deal's
// `active` flag always comes from the membership's status.

import partnersJson from "../data/partners.json" with { type: "json" };
import type {
  PartnerDeal,
  WhopMembership,
  WhopMembershipStatus,
  WhopWebhookEvent,
} from "./types.ts";
import { verifyWhopSignature } from "./verify.ts";

export { WhopWebhookError } from "./verify.ts";

export const MEMBERSHIP_EVENTS = new Set(["membership.activated", "membership.updated"]);

/**
 * Statuses that keep a partner's deal visible. Whop says canceled and expired
 * memberships don't grant access; past_due keeps the deal up while Whop retries
 * the payment. completed, unresolved and scheduled hide it.
 */
export const LIVE_STATUSES: ReadonlySet<WhopMembershipStatus> = new Set([
  "trialing",
  "active",
  "past_due",
]);

export interface HandleOptions {
  /** Signing secret. Defaults to process.env.WHOP_WEBHOOK_SECRET. */
  secret?: string;
  /** Only accept memberships of this product (prod_...). Defaults to process.env.WHOP_PRODUCT_ID; unset accepts any. */
  productId?: string;
  /** Partner list to match against. Defaults to data/partners.json. */
  partners?: readonly PartnerDeal[];
  /** Current time in unix seconds, for tests. */
  nowSeconds?: number;
}

export async function onWhopEvent(
  rawBody: string,
  headers: Record<string, string>,
): Promise<PartnerDeal | null> {
  return handleWhopEvent(rawBody, headers);
}

/** Same as onWhopEvent, with every input overridable for tests. */
export async function handleWhopEvent(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  options: HandleOptions = {},
): Promise<PartnerDeal | null> {
  // 1. Signature first, on the raw body. Throws WhopWebhookError if unsigned or wrong.
  verifyWhopSignature(rawBody, headers, {
    secret: options.secret ?? process.env.WHOP_WEBHOOK_SECRET,
    nowSeconds: options.nowSeconds,
  });

  // 2. Only membership events matter.
  const event = JSON.parse(rawBody) as WhopWebhookEvent;
  if (!MEMBERSHIP_EVENTS.has(event.type) || !isMembership(event.data)) {
    return null;
  }
  const membership = event.data;

  // 3. Only our Campus Partner product, when a product id is configured.
  const productId = options.productId ?? process.env.WHOP_PRODUCT_ID;
  if (productId && membership.product_id !== productId) {
    return null;
  }

  // 4. Find the partner named in the checkout metadata.
  const partnerId = membership.metadata?.partnerId;
  if (typeof partnerId !== "string") {
    return null;
  }
  const partners = options.partners ?? (partnersJson as PartnerDeal[]);
  const partner = partners.find((p) => p.id === partnerId);
  if (!partner) {
    return null;
  }

  // 5. The deal, switched on or off by the membership's status.
  return {
    ...partner,
    whopMembershipId: membership.id,
    active: LIVE_STATUSES.has(membership.status),
  };
}

function isMembership(data: unknown): data is WhopMembership {
  if (typeof data !== "object" || data === null) return false;
  const m = data as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    m.id.startsWith("mem_") &&
    typeof m.status === "string" &&
    typeof m.product_id === "string"
  );
}
