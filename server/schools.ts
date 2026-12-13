// School search for onboarding: any real U.S. college or university, by name, from OpenStreetMap through the
// Photon geocoder (no key). Returns name, city, state and coordinates; the app uses the coordinates for the map and
// for Bilt's restaurant search near the school. Only the query text leaves our server, never student data.

export interface School {
  name: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
  /** Sample-partner area, when the school sits in one (the fictional "Sample partner" deals exist only there). */
  campus: "nyu" | "rutgers-nb" | null;
}

const PHOTON = "https://photon.komoot.io/api/";
const US_BBOX = "-125,24,-66,50"; // continental U.S.
const TIMEOUT_MS = 3000;
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: School[] }>();

/** Areas with sample partners: center and radius in km. */
export const PARTNER_AREAS = [
  { campus: "nyu", lat: 40.7295, lon: -73.9965, km: 3 },
  { campus: "rutgers-nb", lat: 40.5008, lon: -74.4474, km: 5 },
] as const;

export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function partnerArea(at: { lat: number; lon: number }): School["campus"] {
  return PARTNER_AREAS.find((p) => km(at, p) <= p.km)?.campus ?? null;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; city?: string; state?: string; countrycode?: string };
}

/** Pure: Photon features to unique schools (by name and city). */
export function toSchools(features: PhotonFeature[], limit = 8): School[] {
  const seen = new Set<string>();
  const out: School[] = [];
  for (const f of features) {
    const p = f.properties;
    if (!p.name || (p.countrycode && p.countrycode !== "US")) continue;
    const key = `${p.name}|${p.city ?? ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const [lon, lat] = f.geometry.coordinates;
    out.push({ name: p.name, city: p.city ?? "", state: p.state ?? "", lat, lon, campus: partnerArea({ lat, lon }) });
    if (out.length === limit) break;
  }
  return out;
}

export async function searchSchools(query: string, fetcher: typeof fetch = fetch): Promise<School[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return [];
  const hit = cache.get(q.toLowerCase());
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const url = new URL(PHOTON);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "15");
  url.searchParams.set("lang", "en");
  url.searchParams.set("bbox", US_BBOX);
  url.searchParams.append("osm_tag", "amenity:university");
  url.searchParams.append("osm_tag", "amenity:college");
  const res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "bilt-campus-prototype" } });
  if (!res.ok) throw new Error(`school search failed: ${res.status}`);
  const body = (await res.json()) as { features?: PhotonFeature[] };
  const value = toSchools(body.features ?? []);
  cache.set(q.toLowerCase(), { at: Date.now(), value });
  return value;
}
