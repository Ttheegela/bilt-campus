// "Book a table" list: restaurants near the student's current location when they allow it and live Bilt data is
// on; otherwise the campus list. The location goes in a POST body, never a URL.
import { useEffect, useState } from "react";
import { post } from "@/lib/api";
import type { LatLon } from "@/lib/location";
import type { Campus, Deals } from "@/lib/types";

type Merchant = Deals["restaurants"][number];

export function useBookATable(campus: Campus, here: LatLon | undefined, campusList: Merchant[] | undefined) {
  const [near, setNear] = useState<{ merchants: Merchant[]; near: "you" | Campus; source: string }>();
  const lat = here ? Math.round(here.lat * 100) / 100 : undefined;
  const lon = here ? Math.round(here.lon * 100) / 100 : undefined;
  useEffect(() => {
    if (lat == null || lon == null) return setNear(undefined);
    let cancelled = false;
    post<{ merchants: Merchant[]; near: "you" | Campus; source: string }>("/api/restaurants/near", { lat, lon, campus })
      .then((r) => !cancelled && setNear(r))
      .catch(() => !cancelled && setNear(undefined));
    return () => {
      cancelled = true;
    };
  }, [lat, lon, campus]);
  // Near you only when Bilt actually searched there (live data); otherwise it's the campus list.
  if (near?.near === "you") return { restaurants: near.merchants, nearYou: true };
  return { restaurants: campusList, nearYou: false };
}
