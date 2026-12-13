// Makes the ADMIN_PASSWORD_HASH value for Netlify: `node scripts/hash-password.mjs`, then type the admin password.
// Only the scrypt hash is printed; put it in Netlify's environment variables with ADMIN_EMAILS.
import { createInterface } from "node:readline/promises";
import { hashPassword } from "../server/auth.ts";

const rl = createInterface({ input: process.stdin, output: process.stderr });
const password = await rl.question("Admin password (10 or more characters): ");
rl.close();
if (password.length < 10) {
  console.error("Use at least 10 characters.");
  process.exit(1);
}
console.log(await hashPassword(password));
