import assert from "node:assert/strict";
import { test } from "node:test";
import { geocode, withCoords } from "./geocode.ts";

const nyu = { lat: 40.7295, lon: -73.9965 };
const photon = (lon: number, lat: number) => (async () => Response.json({ features: [{ geometry: { coordinates: [lon, lat] } }] })) as unknown as typeof fetch;
const offline = (async () => assert.fail("no network for a saved address")) as unknown as typeof fetch;

test("saved recorded addresses need no network; unplaceable ones get no pin", async () => {
  const [placed, unplaced] = await withCoords(
    [{ address: { street: "68 W 3rd St", city: "New York City", state: "NY" } }, { address: { street: "377 George St", city: "New Brunswick", state: "NJ" } }],
    nyu,
    offline,
  );
  assert.ok(Math.abs(placed.lat! - 40.7294) < 0.001);
  assert.equal("lat" in unplaced, false);
});

test("a match near the search point is used; one far away is a wrong match", async () => {
  assert.deepEqual(await geocode("1 Test Pl, New York, NY", nyu, photon(-73.99, 40.73)), { lat: 40.73, lon: -73.99 });
  assert.equal(await geocode("2 Test Pl, Springfield", nyu, photon(-89.65, 39.78)), undefined);
});
