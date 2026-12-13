// Bilt Checkout (staging, guest mode) for one prepaid student deal. Backend-to-backend only: the client secret and
// access token stay on this server. The one-time launchCode goes only into the checkout URL fragment we hand to the
// student's browser; it is never logged or stored. Source: developers.bilt.com/docs, Checkout SDK 0.3.0.
import { randomUUID } from "node:crypto";

const STAGING = {
  token: "https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token",
  api: "https://staging.partnerapi.biltrewards.com",
  page: "https://staging.biltrewards.com/checkout",
};

/** The one prepaid deal we sell. Sample partner from data/partners.json; Bilt pins the staging client to its own merchant. */
export const PREPAID_DEAL = {
  id: "maple-steam-coffee-pass",
  title: "Coffee Pass: 10 coffees at Maple & Steam Café (partner example)",
  partnerId: "maple-steam-cafe",
  priceCents: 2000,
  valueCents: 2500,
} as const;

let cached: { token: string; until: number } | undefined;

async function accessToken(): Promise<string> {
  if (cached && Date.now() < cached.until) return cached.token;
  const id = process.env.BILT_CHECKOUT_CLIENT_ID?.trim();
  const secret = process.env.BILT_CHECKOUT_CLIENT_SECRET?.trim();
  if (!id || !secret) throw new CheckoutError("Checkout isn't configured on this server.");
  const res = await fetch(STAGING.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new CheckoutError(`Bilt Checkout sign-in failed (${res.status}).`);
  const body = (await res.json()) as { access_token: string; expires_in?: number };
  cached = { token: body.access_token, until: Date.now() + Math.max(30, (body.expires_in ?? 900) - 60) * 1000 };
  return cached.token;
}

export class CheckoutError extends Error {}

async function call<T>(path: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<T> {
  const res = await fetch(STAGING.api + path, {
    method: init.method,
    headers: {
      authorization: `Bearer ${await accessToken()}`,
      "content-type": "application/json",
      ...(init.method === "POST" ? { "idempotency-key": randomUUID() } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401) cached = undefined;
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string; message?: string } };
  if (!res.ok) throw new CheckoutError(`Bilt Checkout: ${json.error?.code ?? res.status}${json.error?.message ? ` (${json.error.message})` : ""}`);
  return json.data as T;
}

export interface SessionView {
  sessionId: string;
  status: string;
  expiresAt?: string;
}

export async function createSession(orderId: string, customerId: string, returnBase: string) {
  const data = await call<SessionView & { launchCode: string }>("/partner/checkout/v1/checkout-sessions", {
    method: "POST",
    body: {
      integratorCustomerId: customerId,
      orderId,
      lineItems: [
        {
          integratorSkuId: PREPAID_DEAL.id,
          title: PREPAID_DEAL.title,
          lineItemType: "PRODUCT",
          quantity: 1,
          unitPriceCents: PREPAID_DEAL.priceCents,
          amountCents: PREPAID_DEAL.priceCents,
          currency: "USD",
        },
      ],
      metadata: { source: "bilt-campus" },
      redirectOverrides: {
        paymentSuccess: `${returnBase}/deals?order=${orderId}`,
        sessionCancel: `${returnBase}/deals`,
        sessionExpired: `${returnBase}/deals`,
      },
    },
  });
  return {
    sessionId: data.sessionId,
    expiresAt: data.expiresAt,
    checkoutUrl: `${STAGING.page}/${data.sessionId}#launchCode=${encodeURIComponent(data.launchCode)}`,
  };
}

export function readSession(sessionId: string) {
  return call<SessionView>(`/partner/checkout/v1/checkout-sessions/${encodeURIComponent(sessionId)}`, { method: "GET" });
}
