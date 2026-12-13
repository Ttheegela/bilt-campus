// Map coordinates for Bilt restaurants, for the pins on the Explore map. Bilt's search returns a street address but no
// coordinates, so the address goes to the Photon geocoder (OpenStreetMap, no key). Only the business address leaves
// our server. Results are cached in memory, and the recorded restaurants' coordinates are saved in
// fixtures/merchant-coords.json (made with this geocoder and the U.S. Census geocoder) so the deployed site never
// waits on a geocoder.
import saved from "../fixtures/merchant-coords.json" with { type: "json" };
import { km } from "./schools.ts";

type Point = { lat: number; lon: number };
type Address = { street?: string; city?: string; state?: string };

const PHOTON = "https://photon.komoot.io/api/";
const TIMEOUT_MS = 2500;
const MAX_KM = 8; // a match farther than this from where Bilt searched is a wrong match
const cache = new Map<string, Point | null>(Object.entries(saved as Record<string, Point | null>));

export const addressKey = (a?: Address) => (a?.street ? [a.street, a.city, a.state].filter(Boolean).join(", ") : undefined);

export async function geocode(address: string, near: Point, fetcher: typeof fetch = fetch): Promise<Point | undefined> {
  if (cache.has(address)) return cache.get(address) ?? undefined;
  try {
    const url = new URL(PHOTON);
    url.searchParams.set("q", address);
    url.searchParams.set("limit", "1");
    url.searchParams.set("lang", "en");
    url.searchParams.set("lat", String(near.lat));
    url.searchParams.set("lon", String(near.lon));
    const res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "bilt-campus-prototype" } });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { features?: { geometry: { coordinates: [number, number] } }[] };
    const c = body.features?.[0]?.geometry.coordinates;
    const p = c ? { lat: c[1], lon: c[0] } : undefined;
    const ok = p && km(p, near) <= MAX_KM ? p : null;
    cache.set(address, ok);
    return ok ?? undefined;
  } catch {
    return undefined; // network trouble: no pin this time, try again next request
  }
}

/** Adds lat/lon to each merchant whose address can be placed; the rest are returned unchanged (no pin). */
export function withCoords<M extends { address?: Address }>(merchants: M[], near: Point, fetcher: typeof fetch = fetch): Promise<(M & { lat?: number; lon?: number })[]> {
  return Promise.all(
    merchants.map(async (m) => {
      const key = addressKey(m.address);
      const p = key ? await geocode(key, near, fetcher) : undefined;
      return p ? { ...m, lat: p.lat, lon: p.lon } : m;
    }),
  );
}
