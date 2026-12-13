// "Book a table" near the student's location: POST /api/restaurants/near. Recorded mode has no data for arbitrary
// places, so it must return the campus list and say so (near = the campus), never pretend it's near the student.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.DATA_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.SESSION_SECRET ??= randomBytes(32).toString("base64");
delete process.env.BILT_MODE;
const { app } = await import("./app.ts");

const near = (body: unknown) =>
  app.request("http://campus.test/api/restaurants/near", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("recorded mode: returns the nearest campus list, labeled as the campus", async () => {
  const r = await near({ lat: 40.7295, lon: -73.9965, campus: "nyu" });
  assert.equal(r.status, 200);
  const body = (await r.json()) as { merchants: { name: string }[]; near: string; source: string };
  assert.equal(body.source, "recorded");
  assert.equal(body.near, "nyu");
  assert.ok(body.merchants.length > 0);
  const rutgers = (await (await near({ lat: 40.5, lon: -74.45, campus: "rutgers-nb" })).json()) as { near: string };
  assert.equal(rutgers.near, "rutgers-nb");
});

test("rejects missing or out-of-range coordinates", async () => {
  for (const bad of [{}, { lat: "40", lon: -73 }, { lat: 91, lon: 0 }, { lat: 0, lon: 181 }, { lat: Number.NaN, lon: 0 }]) {
    assert.equal((await near(bad)).status, 400, JSON.stringify(bad));
  }
});
