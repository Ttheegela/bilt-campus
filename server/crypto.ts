// App-level field encryption for identity data (GLBA Safeguards Rule, 16 CFR 314.4(c)(3)).
// AES-256-GCM, a fresh 96-bit IV per value, key from DATA_ENCRYPTION_KEY (32 bytes, base64). Never logged.
// Stored form: "v1.<iv>.<tag>.<ciphertext>", each part base64url. The version prefix allows key rotation.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function key(raw = process.env.DATA_ENCRYPTION_KEY): Buffer {
  const k = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (k.length !== 32) throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return k;
}

export function encrypt(plaintext: string, rawKey?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(rawKey), iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", ...[iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url"))].join(".");
}

export function decrypt(stored: string, rawKey?: string): string {
  const [version, iv, tag, body] = stored.split(".");
  if (version !== "v1" || !iv || !tag || body === undefined) throw new Error("Unrecognized ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", key(rawKey), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}

/** Shows only the last 4 characters, e.g. for a document number on screen. */
export function mask(value: string): string {
  return value.length <= 4 ? "••••" : `•••• ${value.slice(-4)}`;
}
