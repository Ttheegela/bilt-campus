import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt, mask } from "./crypto.ts";

const k = randomBytes(32).toString("base64");

test("round-trips and never stores plaintext", () => {
  const c = encrypt("N1234567", k);
  assert.ok(!c.includes("N1234567"));
  assert.equal(decrypt(c, k), "N1234567");
  assert.notEqual(encrypt("N1234567", k), c, "fresh IV per value");
});

test("tampering or a wrong key fails", () => {
  const c = encrypt("N1234567", k);
  const parts = c.split(".");
  parts[3] = Buffer.from("x").toString("base64url");
  assert.throws(() => decrypt(parts.join("."), k));
  assert.throws(() => decrypt(c, randomBytes(32).toString("base64")));
  assert.throws(() => encrypt("x", "short"));
});

test("mask shows only the last 4", () => {
  assert.equal(mask("N1234567"), "•••• 4567");
});
