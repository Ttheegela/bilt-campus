// Saves a partner's deal switch from the Whop webhook into partner_deal_state, with an audit_log row.
// Both writes are one SQL statement, so they succeed or fail together. The deal list itself stays in
// data/partners.json; this table only layers "active" over it.

import { q } from "../server/db.ts";
import type { PartnerDeal } from "./types.ts";
import { onWhopEvent } from "./webhook.ts";

export async function savePartnerDeal(deal: PartnerDeal): Promise<void> {
  await q(
    `WITH saved AS (
       INSERT INTO partner_deal_state (partner_id, active, whop_membership_id, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (partner_id) DO UPDATE
         SET active = EXCLUDED.active, whop_membership_id = EXCLUDED.whop_membership_id, updated_at = now()
       RETURNING partner_id, active
     )
     INSERT INTO audit_log (student_id, actor, action, detail)
     SELECT NULL, 'whop', 'partner.deal', jsonb_build_object('partnerId', partner_id, 'active', active) FROM saved`,
    [deal.id, deal.active, deal.whopMembershipId],
  );
}

/**
 * Verifies a Whop webhook and saves the result: the whole job of POST /api/whop/webhook.
 * Throws WhopWebhookError for unsigned or forged requests (respond 401). Returns the saved deal, or null.
 */
export async function handleWhopWebhook(rawBody: string, headers: Record<string, string>): Promise<PartnerDeal | null> {
  const deal = await onWhopEvent(rawBody, headers);
  if (deal) await savePartnerDeal(deal);
  return deal;
}
