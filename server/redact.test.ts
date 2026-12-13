import { test } from "node:test";
import assert from "node:assert/strict";
import { redact } from "./redact.ts";
import { buildUserTurn } from "./concierge.ts";

test("redacts identifiers before text leaves the server", () => {
  const out = redact(
    "I'm anna@nyu.edu, 212-555-0187, passport L898902C3, SEVIS N0012345678, SSN 123-45-6789, card 4111 1111 1111 1111, acct 98765432",
  );
  for (const leaked of ["anna@nyu.edu", "555-0187", "L898902C3", "N0012345678", "123-45-6789", "4111", "98765432"]) {
    assert.ok(!out.includes(leaked), `${leaked} leaked: ${out}`);
  }
  assert.equal(redact("Which cafe gives 3x points near campus?"), "Which cafe gives 3x points near campus?");
  // QA BUG-08: whole document numbers, long digit runs and dates of birth.
  assert.equal(redact("license S00000000000000"), "license [document-number]");
  assert.equal(redact("acct 000123456789"), "acct [number]");
  for (const dob of ["2004-08-12", "08/12/2004"]) assert.equal(redact(`born ${dob}`), "born [date]");
  // QA BUG-15: self-introduced names.
  assert.equal(redact("I'm Priya, new at NYU"), "I'm [name], new at NYU");
  assert.equal(redact("Hi, my name is Priya Shah."), "Hi, my name is [name].");
});

test("the concierge prompt carries facts and the redacted question only", () => {
  const turn = buildUserTurn(
    { campus: "NYU", cardReasons: ["$500 limit = your $500 deposit."], onTimeRentMonths: 8, partnerDeals: ["Maple & Steam Café: 3x"], restaurants: [], perks: ["No foreign transaction fees"] },
    "my email is anna@nyu.edu, why is my limit $500?",
  );
  assert.ok(turn.includes("$500 limit = your $500 deposit."));
  assert.ok(!turn.includes("anna@nyu.edu"));
  assert.ok(!/student_visa|passport|nationality/i.test(turn));
});
