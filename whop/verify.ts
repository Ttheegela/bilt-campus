// Verifies Whop webhook signatures (Standard Webhooks spec), with no dependencies.
//
// Whop's rules (docs.whop.com/developer/guides/webhooks):
// - Headers: webhook-id, webhook-timestamp (unix seconds), webhook-signature.
// - Signed content: `${id}.${timestamp}.${rawBody}`.
// - HMAC-SHA256, base64 result; header value is "v1,<base64>"
//   (several may be listed, separated by spaces).
// - The HMAC key is the UTF-8 bytes of the whole secret, "ws_" prefix included.
// - Reject timestamps more than 5 minutes from now.

import { createHmac, timingSafeEqual } from "node:crypto";

export const DEFAULT_TOLERANCE_SECONDS = 5 * 60;

export type WhopVerificationFailure =
  | "missing_secret"
  | "missing_headers"
  | "bad_timestamp"
  | "timestamp_out_of_range"
  | "no_matching_signature";

export class WhopWebhookError extends Error {
  readonly reason: WhopVerificationFailure;

  constructor(reason: WhopVerificationFailure, message: string) {
    super(message);
    this.name = "WhopWebhookError";
    this.reason = reason;
  }
}

export interface VerifyOptions {
  /** The endpoint's signing secret from Whop, used exactly as given. */
  secret: string | undefined;
  /** Current time in unix seconds. Defaults to the system clock. */
  nowSeconds?: number;
  /** Allowed clock difference in seconds. Defaults to 300. */
  toleranceSeconds?: number;
}

/** Looks up a header by name, ignoring case. */
export function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

/** The base64 HMAC-SHA256 signature Whop sends for this message. */
export function signWhopPayload(
  secret: string,
  id: string,
  timestamp: string | number,
  rawBody: string,
): string {
  return createHmac("sha256", Buffer.from(secret, "utf8"))
    .update(`${id}.${timestamp}.${rawBody}`, "utf8")
    .digest("base64");
}

/**
 * Throws WhopWebhookError unless the request was signed with `secret`.
 * Call this on the raw request body, before parsing it as JSON.
 */
export function verifyWhopSignature(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  { secret, nowSeconds, toleranceSeconds = DEFAULT_TOLERANCE_SECONDS }: VerifyOptions,
): void {
  if (!secret) {
    throw new WhopWebhookError(
      "missing_secret",
      "WHOP_WEBHOOK_SECRET is not set, so the webhook cannot be verified.",
    );
  }

  const id = getHeader(headers, "webhook-id");
  const timestamp = getHeader(headers, "webhook-timestamp");
  const signatureHeader = getHeader(headers, "webhook-signature");
  if (!id || !timestamp || !signatureHeader) {
    throw new WhopWebhookError(
      "missing_headers",
      "Missing webhook-id, webhook-timestamp or webhook-signature header.",
    );
  }

  if (!/^\d+$/.test(timestamp)) {
    throw new WhopWebhookError("bad_timestamp", "webhook-timestamp is not unix seconds.");
  }
  const now = nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > toleranceSeconds) {
    throw new WhopWebhookError(
      "timestamp_out_of_range",
      "webhook-timestamp is too far from the current time.",
    );
  }

  const expected = Buffer.from(signWhopPayload(secret, id, timestamp, rawBody), "base64");
  const matches = signatureHeader
    .split(" ")
    .filter((part) => part.startsWith("v1,"))
    .some((part) => {
      const given = Buffer.from(part.slice(3), "base64");
      return given.length === expected.length && timingSafeEqual(given, expected);
    });

  if (!matches) {
    throw new WhopWebhookError("no_matching_signature", "No webhook signature matched.");
  }
}
