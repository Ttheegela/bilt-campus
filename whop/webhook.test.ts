// Run: node --test whop/
// Uses Node's built-in test runner; Node 23.6+ runs TypeScript directly.

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import sampleEvent from "./fixtures/membership-activated.json" with { type: "json" };
import partners from "../data/partners.json" with { type: "json" };
import type { PartnerDeal } from "./types.ts";
import { signWhopPayload, verifyWhopSignature, WhopWebhookError } from "./verify.ts";
import { handleWhopEvent } from "./webhook.ts";

const SECRET = "ws_test_secret_for_unit_tests_only";
const NOW = 1_800_000_000;

/** Signs a body the way Whop does and returns the three webhook headers. */
function signedHeaders(rawBody: string, secret = SECRET, timestamp = NOW) {
  const id = "msg_test0001";
  return {
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": `v1,${signWhopPayload(secret, id, timestamp, rawBody)}`,
  };
}

/** The sample membership event with some fields replaced. */
function eventWith(changes: { type?: string; data?: Record<string, unknown> }): string {
  return JSON.stringify({
    ...sampleEvent,
    ...(changes.type ? { type: changes.type } : {}),
    data: { ...sampleEvent.data, ...changes.data },
  });
}

async function run(rawBody: string, options: { productId?: string } = {}) {
  return handleWhopEvent(rawBody, signedHeaders(rawBody), {
    secret: SECRET,
    nowSeconds: NOW,
    partners: partners as PartnerDeal[],
    productId: options.productId ?? "",
  });
}

describe("verifyWhopSignature", () => {
  it("accepts Whop's published test vector", () => {
    // From docs.whop.com/developer/guides/webhooks ("Verify manually").
    const rawBody = '{"id":"msg_bQPHmO2eBnHYtWWuxAN9K3Xd","type":"payment.succeeded","api_version":"v1"}';
    const headers = {
      "webhook-id": "msg_bQPHmO2eBnHYtWWuxAN9K3Xd",
      "webhook-timestamp": "1786381404",
      "webhook-signature": "v1,046B11XXOpx7zrQSTM+XYW8FwYZ+NqHCuvMDAF5Wr/A=",
    };
    assert.doesNotThrow(() =>
      verifyWhopSignature(rawBody, headers, {
        secret: "ws_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        nowSeconds: 1786381404,
      }),
    );
  });

  it("accepts a header listing several signatures when one matches", () => {
    const rawBody = '{"hello":"world"}';
    const headers = signedHeaders(rawBody);
    headers["webhook-signature"] = `v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= ${headers["webhook-signature"]}`;
    assert.doesNotThrow(() => verifyWhopSignature(rawBody, headers, { secret: SECRET, nowSeconds: NOW }));
  });

  it("reads headers regardless of letter case", () => {
    const rawBody = '{"hello":"world"}';
    const lower = signedHeaders(rawBody);
    const upper = {
      "Webhook-Id": lower["webhook-id"],
      "Webhook-Timestamp": lower["webhook-timestamp"],
      "Webhook-Signature": lower["webhook-signature"],
    };
    assert.doesNotThrow(() => verifyWhopSignature(rawBody, upper, { secret: SECRET, nowSeconds: NOW }));
  });

  const rejections: Array<[string, () => void, string]> = [
    ["a missing secret", () => verifyWhopSignature("{}", signedHeaders("{}"), { secret: "", nowSeconds: NOW }), "missing_secret"],
    ["unsigned requests", () => verifyWhopSignature("{}", {}, { secret: SECRET, nowSeconds: NOW }), "missing_headers"],
    ["a changed body", () => verifyWhopSignature('{"a":2}', signedHeaders('{"a":1}'), { secret: SECRET, nowSeconds: NOW }), "no_matching_signature"],
    ["the wrong secret", () => verifyWhopSignature("{}", signedHeaders("{}", "ws_other"), { secret: SECRET, nowSeconds: NOW }), "no_matching_signature"],
    ["a timestamp over 5 minutes old", () => verifyWhopSignature("{}", signedHeaders("{}", SECRET, NOW - 301), { secret: SECRET, nowSeconds: NOW }), "timestamp_out_of_range"],
    ["a timestamp over 5 minutes ahead", () => verifyWhopSignature("{}", signedHeaders("{}", SECRET, NOW + 301), { secret: SECRET, nowSeconds: NOW }), "timestamp_out_of_range"],
  ];
  for (const [name, call, reason] of rejections) {
    it(`rejects ${name}`, () => {
      assert.throws(call, (err: unknown) => err instanceof WhopWebhookError && err.reason === reason);
    });
  }
});

describe("handleWhopEvent", () => {
  it("returns the partner's deal, switched on, when the membership activates", async () => {
    const deal = await run(JSON.stringify(sampleEvent));
    assert.ok(deal);
    assert.equal(deal.id, "maple-steam-cafe");
    assert.equal(deal.name, "Maple & Steam Café");
    assert.equal(deal.active, true);
    assert.equal(deal.whopMembershipId, "mem_sampleMaple0001");
    assert.deepEqual(deal.deal, partners[0]!.deal);
  });

  it("switches the deal off when a membership.updated says canceled", async () => {
    const deal = await run(eventWith({ type: "membership.updated", data: { status: "canceled" } }));
    assert.equal(deal?.active, false);
  });

  for (const status of ["expired", "completed", "unresolved", "scheduled"]) {
    it(`switches the deal off for status ${status}`, async () => {
      const deal = await run(eventWith({ type: "membership.updated", data: { status } }));
      assert.equal(deal?.active, false);
    });
  }

  for (const status of ["trialing", "past_due"]) {
    it(`keeps the deal on for status ${status}`, async () => {
      const deal = await run(eventWith({ type: "membership.updated", data: { status } }));
      assert.equal(deal?.active, true);
    });
  }

  it("ignores events that aren't about memberships", async () => {
    const rawBody = JSON.stringify({ id: "msg_x", type: "payment.succeeded", api_version: "v1", data: { id: "pay_x" } });
    assert.equal(await run(rawBody), null);
  });

  it("ignores memberships with no partnerId in their metadata", async () => {
    assert.equal(await run(eventWith({ data: { metadata: {} } })), null);
  });

  it("ignores a partnerId that isn't in the partner list", async () => {
    assert.equal(await run(eventWith({ data: { metadata: { partnerId: "not-a-partner" } } })), null);
  });

  it("ignores memberships of other products when a product id is set", async () => {
    assert.equal(await run(JSON.stringify(sampleEvent), { productId: "prod_somethingElse" }), null);
    assert.ok(await run(JSON.stringify(sampleEvent), { productId: "prod_sampleCampusPartner" }));
  });

  it("rejects a forged event before reading it", async () => {
    const rawBody = JSON.stringify(sampleEvent);
    await assert.rejects(
      handleWhopEvent(rawBody, signedHeaders(rawBody, "ws_attacker"), { secret: SECRET, nowSeconds: NOW }),
      WhopWebhookError,
    );
  });
});

describe("data/partners.json", () => {
  const list = partners as PartnerDeal[];

  it("has 8-12 partners split between NYU and Rutgers New Brunswick", () => {
    assert.ok(list.length >= 8 && list.length <= 12);
    const nyu = list.filter((p) => p.campus === "nyu").length;
    assert.ok(nyu >= 4 && list.length - nyu >= 4);
  });

  it("marks every partner as a sample with a unique id and matching image path", () => {
    assert.equal(new Set(list.map((p) => p.id)).size, list.length);
    for (const p of list) {
      assert.equal(p.sample, true, p.id);
      assert.equal(p.image, `/partners/${p.id}.webp`, p.id);
      assert.match(p.deal.terms, /Sample partner/, p.id);
    }
  });

  it("offers only discounts and points multipliers, with no alcohol", () => {
    for (const p of list) {
      assert.ok(p.deal.type === "discount" || p.deal.type === "points_multiplier", p.id);
      assert.doesNotMatch(`${p.name} ${p.deal.summary} ${p.deal.terms}`, /\b(bar|beer|wine|cocktail|alcohol|liquor)\b/i, p.id);
    }
  });
});
