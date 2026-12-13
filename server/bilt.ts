// Bilt Member MCP reads with two modes:
//   recorded (default, and always on Netlify): scrubbed fixtures from fixtures/, no network.
//   live (BILT_MODE=live, laptop only): the real MCP, falling back to the recording if Bilt is slow or down.
// Live answers are cached briefly so screens stay under 1.5 s; Bilt is never in the path of a tap.
import { AsyncLocalStorage } from "node:async_hooks";
import loyalty from "../fixtures/get_loyalty_user.json" with { type: "json" };
import leases from "../fixtures/list_my_leases.json" with { type: "json" };
import payments from "../fixtures/get_payment_history_v3.json" with { type: "json" };
import rentCredit from "../fixtures/get_rent_credit_balance.json" with { type: "json" };
import creditScore from "../fixtures/get_user_credit_score.json" with { type: "json" };
import cardSummary from "../fixtures/get_bilt_card_account_summary.json" with { type: "json" };
import offers from "../fixtures/get_offers.json" with { type: "json" };
import referral from "../fixtures/get_referral_summary.json" with { type: "json" };
import searchNyu from "../fixtures/omnisearch_nyu.json" with { type: "json" };
import searchRutgers from "../fixtures/omnisearch_rutgers.json" with { type: "json" };
import spicyMoon from "../fixtures/get_reservation_availability_b770e6b3-7532-43da-ae10-85e5b9e06966.json" with { type: "json" };
import { withCoords } from "./geocode.ts";
import { PARTNER_AREAS } from "./schools.ts";

export const READ_TOOLS = {
  get_loyalty_user: loyalty,
  list_my_leases: leases,
  get_payment_history_v3: payments,
  get_rent_credit_balance: rentCredit,
  get_user_credit_score: creditScore,
  get_bilt_card_account_summary: cardSummary,
  get_offers: offers,
  get_referral_summary: referral,
} as const;
export type ReadTool = keyof typeof READ_TOOLS;

export const CAMPUSES = {
  nyu: { label: "NYU", location_name: "Greenwich Village, Manhattan", recorded: searchNyu },
  "rutgers-nb": { label: "Rutgers", latitude: 40.5008, longitude: -74.4474, recorded: searchRutgers },
} as const;
export type Campus = keyof typeof CAMPUSES;

const RECORDED_AVAILABILITY: Record<string, unknown> = { "b770e6b3-7532-43da-ae10-85e5b9e06966": spicyMoon };

export interface BiltResult<T = unknown> {
  data: T;
  source: "live" | "recorded";
  ms: number;
}

const LIVE_TIMEOUT_MS = 4000;
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; value: BiltResult }>();

// Live data is the member's real account, so a request gets it only when the server runs in live mode AND the request
// is allowed (it carries the laptop-only LIVE_ACCESS_TOKEN, when one is set). Everyone else gets the recording.
export const liveScope = new AsyncLocalStorage<boolean>();
export const isLive = () => process.env.BILT_MODE === "live" && liveScope.getStore() !== false;

/** Every call goes through here so latency and fallbacks can be traced. */
async function read<T>(key: string, recorded: T, live: () => Promise<unknown>): Promise<BiltResult<T>> {
  if (!isLive()) return { data: recorded, source: "recorded", ms: 0 };
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as BiltResult<T>;
  const t0 = performance.now();
  try {
    const data = (await Promise.race([
      live(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Bilt timeout")), LIVE_TIMEOUT_MS)),
    ])) as T;
    const value: BiltResult<T> = { data, source: "live", ms: Math.round(performance.now() - t0) };
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (err) {
    console.warn(`Bilt ${key} fell back to recorded data: ${(err as Error).message}`);
    return { data: recorded, source: "recorded", ms: Math.round(performance.now() - t0) };
  }
}

async function live(name: string, args?: Record<string, unknown>) {
  const { callBiltTool } = await import("./bilt-live.ts"); // keeps the MCP SDK out of recorded-mode startup
  return callBiltTool(name, args);
}

export function readTool<K extends ReadTool>(tool: K): Promise<BiltResult<(typeof READ_TOOLS)[K]>> {
  return read(tool, READ_TOOLS[tool], () => live(tool));
}

// Bars and alcohol promotions are left out for students (docs/compliance-framework.md, section 4).
const ALCOHOL = /\b(bar|pub|beer|brew(ery|pub)?|wine|cocktails?|tavern|lounge|taproom)\b/i;

export interface Merchant {
  name: string;
  merchant_catalog_id: string;
  description?: string;
  address?: { street?: string; city?: string; state?: string; neighborhood?: string };
  distance_miles?: number;
  offers?: { value_type: string; value?: string; total_value?: string; earned_with?: string; text?: string }[];
  ranking?: unknown;
}

export async function searchRestaurants(campus: Campus, query = "casual restaurants") {
  const c = CAMPUSES[campus];
  const { recorded, label: _label, ...where } = c;
  const res = await read(`omnisearch:${campus}:${query}`, recorded as { merchants: Merchant[] }, () =>
    live("omnisearch", { query, categories: ["DINING"], page_size: 10, ...where }),
  );
  const kept = (res.data.merchants ?? [])
    .filter((m) => !ALCOHOL.test(`${m.name} ${m.description ?? ""}`))
    .map(({ ranking: _r, ...m }) => m); // drop Bilt's personal ranking hints
  const merchants = await withCoords(kept, PARTNER_AREAS.find((a) => a.campus === campus)!); // map pins
  return { ...res, data: { merchants } };
}

/**
 * Restaurants on Bilt near a point (the student's current location). Live: Bilt's search at that point, rounded to
 * about 1 km. Recorded: there's no recording for arbitrary places, so it returns the campus list and says so in
 * \`near\`. The point is used for this search only: not logged, not stored.
 */
export async function searchRestaurantsNear(at: { lat: number; lon: number }, campus: Campus, query = "casual restaurants") {
  const lat = Math.round(at.lat * 100) / 100;
  const lon = Math.round(at.lon * 100) / 100;
  const recorded = CAMPUSES[campus].recorded as { merchants: Merchant[] };
  const res = await read(`omnisearch:${lat},${lon}:${query}`, recorded, () =>
    live("omnisearch", { query, categories: ["DINING"], page_size: 10, latitude: lat, longitude: lon }),
  );
  const kept = (res.data.merchants ?? [])
    .filter((m) => !ALCOHOL.test(`${m.name} ${m.description ?? ""}`))
    .map(({ ranking: _r, ...m }) => m);
  const near = res.source === "live" ? { lat, lon } : PARTNER_AREAS.find((a) => a.campus === campus)!;
  const merchants = await withCoords(kept, near); // map pins
  return { ...res, data: { merchants }, near: res.source === "live" ? ("you" as const) : campus };
}

export async function availability(merchantId: string, date: string, partySize = 2) {
  const recorded = RECORDED_AVAILABILITY[merchantId] ?? { has_availability: false, available_reservations: [] };
  return read(`availability:${merchantId}:${date}:${partySize}`, recorded, () =>
    live("get_reservation_availability", {
      merchant_catalog_id: merchantId,
      start_time: `${date}T11:00:00`,
      end_time: `${date}T22:00:00`,
      party_size: partySize,
    }),
  );
}

/** On-time rent months from Bilt's rent history: the fact the Rental Passport and the card engine use. */
export function onTimeRentPayments(history: { payments?: { status?: string; date?: string }[] }) {
  const months = new Set<string>();
  for (const p of history.payments ?? []) {
    if (p.status !== "Completed" || !p.date) continue;
    const d = new Date(p.date.replace(" at ", " ")); // "Dec 1, 2026 at 1:30 PM UTC"
    if (!Number.isNaN(d.getTime())) months.add(d.toISOString().slice(0, 7));
  }
  return [...months].sort().reverse();
}
