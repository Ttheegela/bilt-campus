// The secured Bilt Blue card decision. Code makes every credit, limit and eligibility decision from fixed rules
// and returns the specific reasons (Reg B, 12 CFR 1002.9). The language model never decides anything here; it
// may only explain these reasons in plain words.
//
// Inputs never include citizenship, immigration status, issuing country or national origin (Reg B 1002.2(z),
// 1002.6(b)(7)): status only routes onboarding to the right documents.

export const MIN_DEPOSIT_CENTS = 200_00;
export const MAX_DEPOSIT_CENTS = 2_000_00;
/** On-time months of both card and rent before the bank reviews the student for an unsecured card. */
export const GRADUATION_MONTHS = 6;

export interface CardApplication {
  depositCents: number;
  isUnder21: boolean;
  /** Reg Z 1026.51(b)(1)(i): independent income or assets (campus job, scholarship stipend, savings). */
  hasIndependentIncome: boolean;
  /** Reg Z 1026.51(b)(1)(ii): a cosigner aged 21 or older who can pay. */
  hasCosigner21: boolean;
  identityVerified: boolean;
  pledgeAccepted: boolean;
  onTimeRentPayments: number;
}

export interface CardDecision {
  status: "approved" | "declined";
  depositCents: number;
  limitCents: number;
  reasons: string[];
  nextStep: string;
}

export const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function decideSecuredCard(a: CardApplication): CardDecision {
  const declined = (reasons: string[], nextStep: string): CardDecision => ({
    status: "declined",
    depositCents: a.depositCents,
    limitCents: 0,
    reasons,
    nextStep,
  });

  if (!Number.isInteger(a.depositCents) || a.depositCents < MIN_DEPOSIT_CENTS || a.depositCents > MAX_DEPOSIT_CENTS) {
    return declined(
      [`The deposit must be between ${usd(MIN_DEPOSIT_CENTS)} and ${usd(MAX_DEPOSIT_CENTS)}.`],
      "Choose a deposit in that range.",
    );
  }
  if (!a.identityVerified) {
    return declined(["Your identity documents are not verified yet."], "Finish the document step first.");
  }
  if (!a.pledgeAccepted) {
    return declined(
      ["The deposit pledge was not accepted, so the deposit cannot secure the card (Reg Z 1026.12(d))."],
      "Read and accept the deposit pledge.",
    );
  }
  if (a.isUnder21 && !a.hasIndependentIncome && !a.hasCosigner21) {
    return declined(
      ["Under 21, a card needs your own income or assets, or a cosigner aged 21 or older (Reg Z 1026.51(b))."],
      "Add a campus job, scholarship stipend or savings, or add a cosigner.",
    );
  }
  if (!a.hasIndependentIncome && !a.hasCosigner21) {
    return declined(
      ["A card needs your own income or assets, or a cosigner, so the bank can check you can pay (Reg Z 1026.51(a))."],
      "Add a campus job, scholarship stipend or savings, or add a cosigner.",
    );
  }

  const rent = a.onTimeRentPayments;
  return {
    status: "approved",
    depositCents: a.depositCents,
    limitCents: a.depositCents,
    reasons: [
      `${usd(a.depositCents)} limit = your ${usd(a.depositCents)} deposit.`,
      rent > 0
        ? `${rent} on-time rent payment${rent === 1 ? "" : "s"} on the demo Bilt account so far.`
        : "No rent payments on Bilt yet; rent you pay through Bilt will count.",
      ...(a.isUnder21
        ? [a.hasIndependentIncome ? "Under 21: approved on your own income or assets." : "Under 21: approved with your cosigner."]
        : a.hasIndependentIncome
          ? ["You told us you have your own income or savings."]
          : a.hasCosigner21
            ? ["You added a cosigner aged 21 or older."]
            : []),
    ],
    nextStep: `After ${GRADUATION_MONTHS} on-time card payments and ${GRADUATION_MONTHS} on-time rent payments, Bilt's bank reviews you for an unsecured Bilt Blue and returns your deposit.`,
  };
}

/**
 * Where the student stands on the card ladder. Blue first; Obsidian and Palladium are opt-in upgrades with an
 * annual fee, offered only after graduating to an unsecured card.
 */
export function upgradePath(onTimeCardMonths: number, onTimeRentMonths: number): { stage: string; remaining: string[] } {
  const card = Math.max(0, GRADUATION_MONTHS - onTimeCardMonths);
  const rent = Math.max(0, GRADUATION_MONTHS - onTimeRentMonths);
  if (card === 0 && rent === 0) {
    return {
      stage: "Ready for review: unsecured Bilt Blue",
      remaining: ["Once unsecured, you can choose to move up to Obsidian or Palladium if eligible and willing to pay the annual fee."],
    };
  }
  return {
    stage: "Secured Bilt Blue",
    remaining: [
      ...(card ? [`${card} more on-time card payment${card === 1 ? "" : "s"}`] : []),
      ...(rent ? [`${rent} more on-time rent payment${rent === 1 ? "" : "s"}`] : []),
    ],
  };
}
