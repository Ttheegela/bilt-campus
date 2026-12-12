// Shared types for the Whop "Campus Partner" plan.
// PartnerDeal matches the shape in data/partners.sample.json.

export type Campus = "nyu" | "rutgers-nb";

export type PartnerCategory =
  | "cafe"
  | "food"
  | "grocery"
  | "laundry"
  | "phone-repair"
  | "gym";

/** 2x or 3x Bilt points when the student pays with their Bilt card. */
export interface PointsMultiplierDeal {
  type: "points_multiplier";
  multiplier: number;
  summary: string;
  terms: string;
}

/** A percentage discount for students with a Bilt account. */
export interface DiscountDeal {
  type: "discount";
  percentOff: number;
  summary: string;
  terms: string;
}

export type Deal = PointsMultiplierDeal | DiscountDeal;

export interface PartnerDeal {
  /** Stable slug, also the image file name: public/partners/<id>.webp */
  id: string;
  name: string;
  /** Always true in this repo: every card shows "Sample partner". */
  sample: boolean;
  category: PartnerCategory;
  campus: Campus;
  /** Short location label shown on the card, e.g. "Near Washington Square". */
  area: string;
  /** Public path of the card image, e.g. "/partners/<id>.webp". */
  image: string;
  deal: Deal;
  /** Whop membership id (mem_...) of the partner's paid plan, or null if none yet. */
  whopMembershipId: string | null;
  /** True while the partner's Campus Partner plan grants access. */
  active: boolean;
}

// ---- Whop webhook payloads (API v1, docs.whop.com, read Dec 12 2026) ----

/** Membership status values from Whop's Membership schema. */
export type WhopMembershipStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "completed"
  | "canceled"
  | "expired"
  | "unresolved"
  | "scheduled";

/** The fields of Whop's Membership object that this handler reads. */
export interface WhopMembership {
  id: string;
  status: WhopMembershipStatus;
  product_id: string;
  variant_id: string;
  user_id: string | null;
  metadata: Record<string, unknown> | null;
  [field: string]: unknown;
}

/** Whop's webhook envelope (Standard Webhooks, api_version "v1"). */
export interface WhopWebhookEvent<TData = unknown> {
  id: string;
  type: string;
  api_version: string;
  timestamp: string;
  data: TData;
  [field: string]: unknown;
}
