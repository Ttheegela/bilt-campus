import assert from "node:assert/strict";
import { test } from "node:test";
import { partnerArea, searchSchools, toSchools } from "./schools.ts";

const f = (name: string, lat: number, lon: number, city = "New York", countrycode = "US") => ({
  geometry: { coordinates: [lon, lat] as [number, number] },
  properties: { name, city, state: "New York", countrycode },
});

test("schools near the two sample-partner areas get that area; others get none", () => {
  assert.equal(partnerArea({ lat: 40.7295, lon: -73.9965 }), "nyu");
  assert.equal(partnerArea({ lat: 40.5, lon: -74.45 }), "rutgers-nb");
  assert.equal(partnerArea({ lat: 40.8077, lon: -73.9625 }), null); // Columbia, ~9 km from Washington Square
});

test("toSchools dedupes, drops non-U.S. results and keeps coordinates", () => {
  const out = toSchools([
    f("Columbia University", 40.8077, -73.9625),
    f("Columbia University", 40.8077, -73.9625),
    f("University of Toronto", 43.66, -79.39, "Toronto", "CA"),
    f("New York University", 40.7295, -73.9965),
  ]);
  assert.deepEqual(
    out.map((s) => [s.name, s.campus]),
    [
      ["Columbia University", null],
      ["New York University", "nyu"],
    ],
  );
  assert.equal(out[0].lat, 40.8077);
});

test("searchSchools sends only the query and handles short input", async () => {
  assert.deepEqual(await searchSchools("a"), []);
  let seen = "";
  const fake = (async (url: URL) => {
    seen = String(url);
    return new Response(JSON.stringify({ features: [f("Stevens Institute of Technology", 40.745, -74.025, "Hoboken")] }));
  }) as unknown as typeof fetch;
  const out = await searchSchools("stevens test", fake);
  assert.equal(out[0].name, "Stevens Institute of Technology");
  assert.match(seen, /q=stevens\+test/);
  assert.match(seen, /osm_tag=amenity%3Auniversity/);
});
