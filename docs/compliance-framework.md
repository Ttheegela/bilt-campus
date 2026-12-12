# Bilt Campus: compliance by design

Sat Dec 12. Citations checked against regulation text on consumerfinance.gov, law.cornell.edu, nysenate.gov and ice.gov. Not legal advice; this is how the product is designed to sit inside existing rules.

## Who carries what
- Bilt is not a bank. The card, the deposit account and credit reporting sit with Bilt's card-issuing partner bank, which already runs identity checks, anti-money-laundering, lending and credit-reporting programs.
- Bilt Campus is the member experience on top. It collects only what those programs need, and it never makes a credit decision with AI.
- **AI rule:** code makes every credit, limit and eligibility decision from fixed rules with listed reasons. The language model only explains them in plain words and suggests deals. Reg B 12 CFR 1002.9 requires the specific principal reasons for any adverse action, however the decision was made. (The CFPB's two circulars on AI and adverse action, 2022-03 and 2023-03, were withdrawn May 12, 2025; the rule itself still applies.)

## 1. Onboarding: identity and student status
| Rule | What it requires | How Bilt Campus does it |
|---|---|---|
| Customer Identification Program, 31 CFR 1020.220(a)(2) | Name, date of birth, address, ID number. A non-U.S. person may give a passport number and country of issuance, or an alien ID card number, instead of an SSN. | An F-1 student with no SSN onboards with passport + I-20. No SSN wall. |
| Same rule, records, 1020.220(a)(3) | Keep the identifying info (5 years after the account closes) and a description of the document relied on: type, number, place of issue, issue and expiry dates, how it was verified and the result (5 years after the record is made). | Store that description. Delete the document images after the check. |
| ECOA / Reg B, 12 CFR 1002.5(e) and 1002.6(b)(7) | A lender may ask about, and consider, permanent residency and immigration status. National origin is a prohibited basis (1002.2(z)). | The question is "citizenship or immigration status", never "nationality" or country of origin. |
| SEVIS | ICE describes SEVIS users as school officials (DSOs) and government users. No private-company access is described. | We read the SEVIS ID printed on the I-20 and verify the document. We do not claim a SEVIS integration. The program end date on the I-20 sets when we re-check status. |
| OFAC sanctions screening | Screen every new customer. | Done by the partner bank's existing screening; shown as one step in the onboarding timeline. |
| GLBA Safeguards Rule, 16 CFR 314.4(c)(3) | Encrypt customer information held or sent. | Visa documents are encrypted in transit and at rest, kept only until verified. Privacy notice on the first screen. |

## 2. Home, property manager and rent: building credit
| Rule | What it requires | How Bilt Campus does it |
|---|---|---|
| FCRA furnisher duties, 15 USC 1681s-2 | Report accurately; investigate disputes. | Rent reporting is opt-in. The student sees exactly what is reported each month and has a "this is wrong" button. |
| (product fact) | Bilt's app already links a home and property manager; the Bilt MCP reads rent but cannot change it. | We reuse Bilt's existing home setup and read rent through the MCP. We don't rebuild it. |

## 3. Secured Bilt Blue card (credit builder)
Students start on Bilt Blue, the free card and Bilt's most-issued card (Bilt's CTO, Sat Dec 12). Students who become eligible and are willing to pay the annual fee can move up to Obsidian or Palladium through an upgrade option in the app.

| Rule | What it requires | How Bilt Campus does it |
|---|---|---|
| Reg Z offset ban, 12 CFR 1026.12(d) | A card issuer can't take card debt out of a customer's deposit account, except under a security interest the customer affirmatively agreed to and that was disclosed (comment 12(d)(2)-1). | At signup the student ticks a plain-language pledge: "This deposit secures your card. If you don't pay, Bilt's bank can use it." The deposit is held separately, not spent. |
| Reg Z under-21 rule, 12 CFR 1026.51(b) | Under 21: a written application showing independent ability to pay, or a cosigner aged 21+ who can pay. | Ability-to-pay check counts on-campus income, scholarship and savings. Otherwise a cosigner path. |
| Reg B adverse action, 12 CFR 1002.9 | Give the specific principal reasons for a denial or a worse offer. | The limit screen always shows its reasons ("$500 limit = your $500 deposit; 3 on-time rent payments so far") and the path to an unsecured card. |
| Reg Z college agreements, 12 CFR 1026.57(d) | Issuers send the CFPB a yearly report with each college card agreement and payment totals. | Any university partnership is listed for the bank's yearly report. |
| Deposit insurance accuracy | Don't overstate FDIC coverage. | Copy says "held at [partner bank], Member FDIC", nothing broader. |

## 4. Student deals platform
| Rule | What it requires | How Bilt Campus does it |
|---|---|---|
| Reg Z college marketing, 12 CFR 1026.57(c) | No tangible items (gift cards, T-shirts, food) to get students to apply on or near campus (within 1,000 feet, comment 57(c)-3). Discounts and reward points are not tangible items (comment 57(c)-1). | Deals are points multipliers and discounts only. No free-pizza sign-up tables. |
| Alcohol | Many undergraduates are under 21. | Bars and alcohol promotions are left out. |
| Card data (PCI) | Card numbers must be handled by a compliant processor. | Prepaid deals are sold through Bilt Checkout; Bilt Campus never sees a card number. |

## 5. Housing referral and the "housing score"
| Rule | What it requires | How Bilt Campus does it |
|---|---|---|
| FCRA, 15 USC 1681a(f) | A company that regularly assembles or evaluates facts about consumers for third parties can be a consumer reporting agency, with accuracy, dispute and permissible-purpose duties. Rental decisions are a permissible purpose, so landlord use is in scope. Whether a ratings product counts depends on its facts. | **Two-way ratings, like Uber** (riders and drivers rate each other): tenants rate property managers on repairs and deposit returns; property managers rate tenants. Tenant ratings sit in a **Rental Passport** the student owns, using objective items only: on-time rent from Bilt, lease completed, move-out inspection passed with photos. No free-form "cleanliness" scores. The student shares it per application, sees every item, and can dispute any of them. |
| Fair Housing Act, 42 USC 3604(a) and (b) | National origin is a protected class in housing. | The Passport never shows citizenship, visa status or country. |
| NY Real Property Law 440 and 442 | Negotiating a rental for a fee needs a broker license (440); brokers can't share commission with unlicensed people who help (442). | The referral reward is a Bilt member-get-member points reward, paid by Bilt. Property managers don't pay per tenant through the referrer. |

## What to show judges
- **In the app:** the status question wording, passport + I-20 instead of an SSN, the pledge checkbox, reasons on the limit screen, the Rental Passport share toggle and dispute button.
- **One slide:** the five features down the side, "rule → how we comply" across.
- **Line for Bilt's CTO:** an international student can onboard, build credit from rent, and get a card on day one, using rules Bilt's partner bank already follows.
