// QA: redaction edge cases. Formats students actually type, and everyday text that must pass through unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { redact } from "./redact.ts";

const gone = (input: string, secret: string) => assert.ok(!redact(input).includes(secret), `${secret} survived: ${redact(input)}`);

test("emails in any case, phones in common U.S. formats", () => {
  gone("reach me at Anna.Sample@NYU.EDU", "Anna.Sample");
  for (const p of ["+1 (212) 555-0187", "212.555.0187", "2125550187", "(212) 555 0187"]) gone(`call ${p}`, "555");
});

test("passport, SEVIS and SSN/ITIN in upper or lower case, with or without dashes", () => {
  gone("passport l898902c3", "898902");
  gone("passport X1234567", "1234567");
  gone("sevis n0012345678", "0012345678");
  gone("my I-20 number is N0012345678.", "0012345678");
  gone("ssn 123-45-6789", "6789");
  gone("ssn 123456789", "123456789");
  gone("ITIN 912-70-1234", "1234");
});

test("card numbers with spaces, dashes or none", () => {
  for (const c of ["4111 1111 1111 1111", "4111-1111-1111-1111", "4111111111111111", "3782 822463 10005"]) gone(`card ${c}`, c.slice(-4));
});

test("long license and account numbers are removed whole", { todo: "BUG-08: the phone rule runs first and eats the last 10 digits, leaving a prefix (\"S0000[phone]\", \"00[phone]\")" }, () => {
  assert.equal(redact("license S00000000000000"), "license [document-number]");
  assert.ok(!/\d/.test(redact("account 000123456789")), redact("account 000123456789"));
});

test("dates of birth are removed", { todo: "BUG-08: dates such as 2004-08-12 pass through; a DOB is personal data" }, () => {
  gone("my birthday is 2004-08-12", "2004-08-12");
  gone("born 08/12/2004", "08/12/2004");
});

test("everyday questions pass through unchanged", () => {
  for (const s of [
    "Is rent $1,850 due Jan 1, 2027?",
    "Which cafe gives 3x points near campus?",
    "What's on Rent Day 2026?",
    "Can I get a $2,000 limit?",
    "zip 08901, room 4B12",
    "Is a 712 credit score good?",
  ]) {
    assert.equal(redact(s), s);
  }
});
