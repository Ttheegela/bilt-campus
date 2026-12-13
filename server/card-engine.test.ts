import { test } from "node:test";
import assert from "node:assert/strict";
import { decideSecuredCard, upgradePath, type CardApplication } from "./card-engine.ts";

const base: CardApplication = {
  depositCents: 500_00,
  isUnder21: false,
  hasIndependentIncome: true,
  hasCosigner21: false,
  identityVerified: true,
  pledgeAccepted: true,
  onTimeRentPayments: 3,
};

test("limit equals deposit and the reasons say why", () => {
  const d = decideSecuredCard(base);
  assert.equal(d.status, "approved");
  assert.equal(d.limitCents, 500_00);
  assert.equal(d.reasons[0], "$500 limit = your $500 deposit.");
  assert.equal(d.reasons[1], "3 on-time rent payments on the demo Bilt account so far.");
});

test("deposit outside the range is declined with a reason", () => {
  for (const depositCents of [0, 199_99, 2_000_01, 12.5]) {
    const d = decideSecuredCard({ ...base, depositCents });
    assert.equal(d.status, "declined");
    assert.equal(d.limitCents, 0);
    assert.match(d.reasons[0]!, /between \$200 and \$2,000/);
  }
});

test("no pledge, no card (Reg Z offset rule)", () => {
  const d = decideSecuredCard({ ...base, pledgeAccepted: false });
  assert.equal(d.status, "declined");
  assert.match(d.reasons[0]!, /1026\.12\(d\)/);
});

test("unverified identity is declined", () => {
  assert.equal(decideSecuredCard({ ...base, identityVerified: false }).status, "declined");
});

test("ability to pay is checked at every age (Reg Z 1026.51(a))", () => {
  const d = decideSecuredCard({ ...base, hasIndependentIncome: false });
  assert.equal(d.status, "declined");
  assert.match(d.reasons[0]!, /1026\.51\(a\)/);
  assert.equal(decideSecuredCard({ ...base, hasIndependentIncome: false, hasCosigner21: true }).status, "approved");
});

test("under 21 needs own income or a cosigner", () => {
  assert.equal(decideSecuredCard({ ...base, isUnder21: true, hasIndependentIncome: false }).status, "declined");
  assert.equal(decideSecuredCard({ ...base, isUnder21: true, hasIndependentIncome: true }).status, "approved");
  assert.equal(decideSecuredCard({ ...base, isUnder21: true, hasCosigner21: true }).status, "approved");
});

test("upgrade path counts down to the unsecured review", () => {
  assert.deepEqual(upgradePath(2, 6).remaining, ["4 more on-time card payments"]);
  assert.equal(upgradePath(6, 8).stage, "Ready for review: unsecured Bilt Blue");
});
