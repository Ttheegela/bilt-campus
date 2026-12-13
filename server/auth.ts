// Sign-in helpers (F13 in issue #19): phone numbers and one-time codes (how Bilt signs members in), email and
// passwords. Node's crypto only. The routes are in server/app.ts ("sign-in").
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

/** A U.S. number in any common format to E.164 (+12125550101); anything else is null. */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return /^[2-9]\d{9}$/.test(ten) ? `+1${ten}` : null;
}

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export const maskPhone = (phone: string) => `•••• ${phone.slice(-4)}`;
export const maskEmail = (email: string) => `${email[0]}•••@${email.split("@")[1]}`;

/** Six digits. Only an HMAC of (phone, code) is stored. */
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hashCode = (secret: string, phone: string, code: string) => createHmac("sha256", secret).update(`${phone}:${code}`).digest("hex");
export const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const scryptAsync = (password: string, salt: Buffer, length: number, cost: { N: number; r: number; p: number }) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, length, cost, (err, key) => (err ? reject(err) : resolve(key))));
const COST = { N: 16384, r: 8, p: 1 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password.normalize("NFKC"), salt, 32, COST);
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, N, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const got = await scryptAsync(password.normalize("NFKC"), Buffer.from(salt, "base64"), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(got, expected);
}

/** A stored hash for an unknown email, so a wrong email takes as long as a wrong password. */
export const DUMMY_HASH = await hashPassword(randomBytes(12).toString("hex"));

/** Admins are the emails in ADMIN_EMAILS (comma-separated), set on Netlify. */
export const isAdminEmail = (email: string | null | undefined) =>
  !!email && (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).includes(email);
