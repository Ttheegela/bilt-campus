// The device's current location, for the Explore map and the restaurant search. The map area goes to Esri (map tiles)
// and the point to our server for Bilt's restaurant search near you; neither is stored by Bilt Campus.
// Web: the browser's geolocation (asks the user; needs https or localhost). Elsewhere it reports "unavailable" and
// the map falls back to the campus.
import { useEffect, useSyncExternalStore } from "react";

export type LatLon = { lat: number; lon: number };
export type LocationState =
  | { status: "idle" | "asking" | "denied" | "unavailable" }
  | { status: "granted"; coords: LatLon; accuracyM: number };

let state: LocationState = { status: "idle" };
const listeners = new Set<() => void>();
const set = (next: LocationState) => {
  state = next;
  listeners.forEach((l) => l());
};

/** Asks for the current position. Safe to call again, for example after the user said no the first time. */
export function requestLocation() {
  const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
  if (!geo) return set({ status: "unavailable" });
  if (state.status === "asking") return;
  set({ status: "asking" });
  geo.getCurrentPosition(
    (p) => set({ status: "granted", coords: { lat: p.coords.latitude, lon: p.coords.longitude }, accuracyM: p.coords.accuracy }),
    (e) => set({ status: e.code === 1 ? "denied" : "unavailable" }), // 1 = PERMISSION_DENIED
    { enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 10_000 },
  );
}

/** Current location state; asks once on first use. */
export function useCurrentLocation(): LocationState {
  const s = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
    () => state,
  );
  useEffect(() => {
    if (state.status === "idle") requestLocation();
  }, []);
  return s;
}

/** Distance in kilometres between two points. */
export function distanceKm(a: LatLon, b: LatLon): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
