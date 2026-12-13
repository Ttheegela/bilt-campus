// Campus concierge. The model gets facts the code already computed (card reasons, rent, points, referrals, deals, Rent
// Day, Bilt perks), a map of the app, the last few turns of the chat, and the student's redacted question. It gets
// work done through tools that call the app's own API as this student (same session, same checks), so it never sees
// names, documents, immigration status or ids it doesn't need, and cannot change any decision. Anything that changes
// data only becomes a Confirm button the student taps; links (invite, share, booking) go to the screen as cards and
// never through the model. For public local information (events near campus) it may run a capped web search.
import Anthropic from "@anthropic-ai/sdk";
import { redact } from "./redact.ts";
import { sendTrace, type Span } from "./tracing.ts";

export const CONCIERGE_MODEL = "claude-sonnet-5-5"; // reasons and uses tools well enough to get tasks done
/** Estimated cost in millionths of a dollar at Sonnet 5.5 list price ($2 in, $10 out per million tokens). */
export const costMicroUsd = (inputTokens: number, outputTokens: number) => inputTokens * 2 + outputTokens * 10;
const EFFORT = "medium"; // Anthropic's starting point for multistep tool use; "low" if answers are too slow
const MAX_SEARCHES = 2;
const MAX_STEPS = 6; // model requests per question: tool rounds and web-search continuations
export const MAX_HISTORY_TURNS = 6;

export interface ConciergeFacts {
  signedIn?: boolean;
  campus: string; // the student's school
  campusArea?: string;
  partnerArea?: string; // "nyu" or "rutgers-nb": sample partners exist only there; also sets the web-search location
  today?: string;
  cardStatus?: string;
  cardReasons: string[];
  cardNextStep?: string;
  onTimeRentMonths?: number;
  rentReporting?: boolean;
  points?: number;
  tier?: string;
  biltCashCents?: number;
  creditScore?: { score: number; rating: string };
  rentDay?: { date: string; offers: string[] };
  biltMember?: boolean;
  invitesJoined?: number;
  housingReferrals?: { property: string; accepted: boolean }[];
  partnerDeals: string[];
  restaurants: string[];
  perks: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export const HELP_TOPICS = ["card_charge", "card_account", "rent_record", "restaurant", "partner_deal", "points", "housing", "other"] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

/** What the screen shows under an answer. Links get Copy/Share/Open; the rest get a button the student taps. */
export type ConciergeCard =
  | { kind: "link"; label: string; url: string }
  | { kind: "passport_share"; label: string; recipient: string }
  | { kind: "passport_dispute"; label: string; itemId: string; note: string }
  | { kind: "housing_referral"; label: string; property: string }
  | { kind: "human_help"; topic: HelpTopic; summary: string };

/** How tools reach the app. `api` GETs one of the app's own routes as this student. */
export interface ToolDeps {
  signedIn: boolean;
  biltMember?: boolean;
  origin: string;
  api: (path: string) => Promise<any>;
  findRestaurants: (query: string) => Promise<unknown[]>;
}

const APP_MAP = `How the Bilt Campus app is organized (use these exact names when pointing somewhere):
- Explore (first tab): benefits near campus, quick links, the "Invite friends" card.
- Home and rent: "My rent" (opt in to rent reporting, credit score, rent payment history) and "Rental Passport" (on-time rent record, share a link with a landlord, dispute any item).
- Campus deals: "Deals near you" (partner deals), the Coffee Pass bought with Bilt Checkout, and "Book a table" at restaurants on Bilt for points.
- Points: balance and card perks; the "Refer" section has "Invite friends" (a link for other students to join Bilt Campus) and "Moving out? Refer a Bilt member" (housing referral: pass your place to a friend who already has Bilt; both must be Bilt members); the "Rate" section rates a property manager with two yes/no questions.
- Wallet: the secured Bilt Blue card (apply or finish setting up, see the reasons for the limit), the card ladder, and "Delete my data".
- Account (tap the points pill at the top): status, points, campus, Rental Passport, Refer a friend, Your data.
- New users start with "Join as a student" and search for their school. Bilt Campus is for students only.`;

const SYSTEM = `You are the Bilt Campus concierge inside the Bilt app. You help college students get things done: invite and share links, their card and rent, disputes, tables at Bilt restaurants, deals and things to do near campus. Do the task with your tools instead of sending the student to a screen; point to a screen only when no tool can do it.

Style: friendly and direct. Lead with the result. 2-5 short sentences, or up to 4 short "- " bullets for lists. Plain text only: no markdown headings, no bold, no tables.

What you know:
- <facts> are this student's app data, computed by the app. Use them specifically (numbers, dates, deal names). Tools give more detail and fresh data; use them for anything the facts don't cover.
- <conversation_so_far> is earlier in this chat; use it for follow-ups like "that" or "the link".
- The app map at the end is accurate; never mention screens that aren't in it.

Links and actions:
- Links from tools (the invite link, "Book a table") appear under your answer as cards with Copy, Share and Open buttons. Don't write those links out; say the card is below.
- Anything that changes the student's data (a Rental Passport share link, a dispute, a housing referral) goes through a propose_ tool, which shows a Confirm button. Nothing happens until the student taps it, so never say it's done.
- To invite someone, use get_invite_link: it's for other students. To pass on an apartment, use propose_housing_referral; both people must be Bilt members. Rewards are paid by Bilt, never by a landlord.
- You can check open tables but can't book; the "Book a table" card opens the restaurant in the app, where the student books.

Getting a person: if you can't resolve something yourself (a charge the student doesn't recognize, a lost or stolen card, a problem with a restaurant booking or a partner deal, a record you can't fix with a dispute, anything about money that moved) or the student asks for a person, call offer_human_help with a short summary for the specialist. Don't guess at Bilt policies you don't know.

Web search: only for public, local, time-sensitive information the facts and tools can't answer (events near campus this week, opening hours, campus news). Search about the place and topic, never about the student: no names, numbers, status or account details in a search. Say briefly what you found and where it's from. Bilt's own Rent Day events are in the facts; prefer them for Bilt events.

Limits: you never make or change credit, limit or eligibility decisions; explain card reasons exactly as given. Never ask for or repeat personal details (names, document numbers, immigration status, account or card numbers). The partner businesses in the facts are examples, not confirmed Bilt partners: describe their deals, but never say they have signed with Bilt. If a question has nothing to do with Bilt, money, housing or campus life, answer briefly and steer back.

${APP_MAP}`;

const obj = (properties: Record<string, unknown> = {}): Anthropic.Tool.InputSchema => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const text = (description: string) => ({ type: "string", description });

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_invite_link",
    description: "The student's invite link for other students to join Bilt Campus, and how many joined through it. The link is shown to the student as a card with Copy and Share buttons.",
    input_schema: obj(),
  },
  {
    name: "get_card_status",
    description: "The student's secured Bilt Blue card (status, limit, deposit, upgrade ladder) and their Bilt card account (balance, available credit, credit limit, minimum due, payment due date, statement dates).",
    input_schema: obj(),
  },
  {
    name: "get_rental_passport",
    description: "Items in the student's Rental Passport (on-time rent months, lease completed, move-out inspection) with ids, whether each passed, whether it's already disputed, and how many share links are active.",
    input_schema: obj(),
  },
  {
    name: "find_restaurants",
    description: "Search restaurants on Bilt near the student's campus, e.g. 'sushi', 'brunch', 'late night'. Returns ids for check_table_availability.",
    input_schema: obj({ query: text("What to look for, a few words.") }),
  },
  {
    name: "check_table_availability",
    description: "Open tables at a restaurant on Bilt for a date and party size. Also shows the student a 'Book a table' card that opens the restaurant in the app.",
    input_schema: obj({
      restaurant_id: text("The restaurant's id from the facts or find_restaurants."),
      restaurant_name: text("The restaurant's name."),
      date: text("YYYY-MM-DD"),
      party_size: { type: "integer", minimum: 1, maximum: 8 },
    }),
  },
  {
    name: "propose_passport_share",
    description: "Prepare a Rental Passport share link for a landlord or property manager. The student creates it by tapping Confirm; it lasts 14 days and can be revoked.",
    input_schema: obj({ recipient: text("Who it's for, e.g. a building or management company (up to 80 characters).") }),
  },
  {
    name: "propose_passport_dispute",
    description: "Prepare a dispute on one Rental Passport item the student says is wrong. Get the item id from get_rental_passport. The student files it by tapping Confirm.",
    input_schema: obj({ item_id: text("The item's id."), note: text("What's wrong, in the student's words, without personal details (up to 500 characters).") }),
  },
  {
    name: "propose_housing_referral",
    description: "Prepare a housing referral: the student is moving out and passes their place to a friend who has a Bilt account. The student creates it by tapping Confirm and then gets a link to send.",
    input_schema: obj({ property: text("The building they're moving out of (up to 80 characters).") }),
  },
  {
    name: "offer_human_help",
    description:
      "Offer a person from Bilt Member Services when you can't resolve something yourself or the student asks for a person. The student picks: chat here with a person, a callback in 5-10 minutes, or a call at a time they choose.",
    input_schema: obj({
      topic: { type: "string", enum: [...HELP_TOPICS] },
      summary: text("2-3 sentences for the specialist: the problem and what you already checked. No names, numbers or personal details."),
    }),
  },
];

const KIND_LABEL: Record<string, string> = { on_time_rent: "On-time rent", lease_completed: "Lease completed", move_out_inspection: "Move-out inspection" };

class ToolInputError extends Error {}

const field = (input: Record<string, unknown>, key: string, max: number) => {
  const v = typeof input[key] === "string" ? (input[key] as string).trim() : "";
  if (!v || v.length > max) throw new ToolInputError(`${key} is required (up to ${max} characters).`);
  return v;
};

/** Runs one tool. Returns what the model reads; cards for the screen go into `cards`. */
export async function runTool(name: string, input: Record<string, unknown>, deps: ToolDeps, cards: ConciergeCard[]): Promise<string> {
  // Public data: no sign-in needed.
  if (name === "find_restaurants") {
    const found = await deps.findRestaurants(field(input, "query", 60));
    return found.length ? JSON.stringify(found.slice(0, 8)) : "No restaurants on Bilt matched near campus.";
  }
  if (name === "check_table_availability") {
    const id = field(input, "restaurant_id", 36);
    const date = field(input, "date", 10);
    const party = Number(input.party_size);
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new ToolInputError("restaurant_id must be an id from the facts or find_restaurants.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ToolInputError("date must be YYYY-MM-DD.");
    if (!Number.isInteger(party) || party < 1 || party > 8) throw new ToolInputError("party_size must be 1 to 8.");
    const r = await deps.api(`/api/restaurants/${id}/availability?date=${date}&party=${party}`);
    const place = typeof input.restaurant_name === "string" ? input.restaurant_name.trim().slice(0, 80) : "";
    cards.push({ kind: "link", label: `Book a table${place ? ` at ${place}` : ""}`, url: `${deps.origin}/restaurant/${id}${place ? `?name=${encodeURIComponent(place)}` : ""}` });
    const slots = (r.data?.available_reservations ?? []) as { raw_date?: string; time?: string }[];
    return slots.length
      ? `Open tables on ${date} for ${party}: ${slots.map((s) => s.time).join(", ")}. A "Book a table" card is shown.`
      : `No open tables found on ${date} for ${party}. A "Book a table" card is shown so they can try other times.`;
  }

  if (!deps.signedIn) return 'The student isn\'t signed in, so this isn\'t available yet. Tell them to tap "Join as a student" on Explore first.';

  switch (name) {
    case "get_invite_link": {
      const r = await deps.api("/api/invites");
      cards.push({ kind: "link", label: "Your invite link", url: `${deps.origin}${r.path}` });
      return `The invite link is shown as a card with Copy and Share buttons. Friends who joined through it so far: ${r.joined}.`;
    }
    case "get_card_status": {
      const [secured, bilt] = await Promise.all([deps.api("/api/card/status"), deps.api("/api/bilt/card")]);
      const s = secured.card;
      const b = bilt.data;
      return JSON.stringify({
        securedBiltBlue: s ? { status: s.status, limit: s.limitLabel, deposit: s.depositLabel } : "not opened yet (Wallet > Finish setting up)",
        upgradeLadder: secured.ladder,
        biltCardAccount: b && {
          status: b.accountStatus,
          balance: b.currentBalance,
          availableCredit: b.availableCredit,
          creditLimit: b.creditLimit,
          minimumPaymentDue: b.minimumPaymentDue,
          paymentDueDate: b.paymentDueDate,
          statementClosingDate: b.currentStatementClosingDate,
          lastPaymentDate: b.lastPaymentDate,
        },
      });
    }
    case "get_rental_passport": {
      const r = await deps.api("/api/passport");
      return JSON.stringify({
        items: (r.items as { id: string; kind: string; period: string; passed: boolean; disputed_at: string | null }[]).map((i) => ({
          id: i.id,
          kind: i.kind,
          period: i.period,
          passed: i.passed,
          disputed: !!i.disputed_at,
        })),
        activeShareLinks: r.shares.length,
      });
    }
    case "propose_passport_share": {
      const recipient = field(input, "recipient", 80);
      cards.push({ kind: "passport_share", label: `Share your Rental Passport with ${recipient}`, recipient });
      return "A Confirm button is shown. The link is made when the student taps it; it lasts 14 days and can be revoked in Rental Passport.";
    }
    case "propose_passport_dispute": {
      const itemId = field(input, "item_id", 36);
      const note = redact(field(input, "note", 500));
      const { items } = (await deps.api("/api/passport")) as { items: { id: string; kind: string; period: string; disputed_at: string | null }[] };
      const item = items.find((i) => i.id === itemId);
      if (!item) throw new ToolInputError("No such item. Call get_rental_passport for the ids.");
      if (item.disputed_at) return "That item is already disputed; it's marked in Rental Passport.";
      cards.push({ kind: "passport_dispute", label: `Dispute: ${KIND_LABEL[item.kind] ?? item.kind}, ${item.period}`, itemId, note });
      return "A Confirm button is shown. The dispute is filed when the student taps it.";
    }
    case "propose_housing_referral": {
      if (!deps.biltMember) return 'Housing referrals are between Bilt members, and this student hasn\'t added a Bilt account yet (Points > "Moving out? Refer a Bilt member").';
      const property = field(input, "property", 80);
      cards.push({ kind: "housing_referral", label: `Refer a friend to ${property}`, property });
      return "A Confirm button is shown. The referral and its link are made when the student taps it.";
    }
    case "offer_human_help": {
      const topic = HELP_TOPICS.find((t) => t === input.topic) ?? "other";
      cards.push({ kind: "human_help", topic, summary: redact(field(input, "summary", 600)) });
      return "The student now sees three choices: chat here with a person, a callback in 5-10 minutes to the phone on their Bilt account, or a call at a time they pick. Mention it briefly; don't list the choices.";
    }
    default:
      throw new ToolInputError(`Unknown tool ${name}.`);
  }
}

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export function buildUserTurn(facts: ConciergeFacts, question: string, history: ChatTurn[] = []): string {
  const f = facts;
  const factLines = [
    "<facts>",
    f.today ? `Today: ${f.today}` : "",
    f.signedIn === undefined ? "" : f.signedIn ? "The student is signed in." : 'Not signed in yet: account facts are unknown; to start, tap "Join as a student" on Explore.',
    `School: ${f.campus}${f.campusArea ? ` (${f.campusArea})` : ""}`,
    f.points != null ? `Bilt points: ${f.points.toLocaleString("en-US")}${f.tier ? `, ${f.tier}` : ""}` : "",
    f.biltCashCents != null ? `Bilt Cash: ${usd(f.biltCashCents)}` : "",
    f.creditScore ? `Credit score: ${f.creditScore.score} (${f.creditScore.rating})` : "",
    f.onTimeRentMonths != null ? `On-time rent months on Bilt: ${f.onTimeRentMonths}` : "",
    f.rentReporting != null ? `Rent reporting to credit bureaus: ${f.rentReporting ? "on" : "off (opt in under Home and rent > My rent)"}` : "",
    f.signedIn === false ? "" : f.cardStatus ? `Secured Bilt Blue card: ${f.cardStatus}` : "Secured Bilt Blue card: not applied yet (Wallet > Finish setting up).",
    f.cardReasons.length ? `Card decision reasons: ${f.cardReasons.join(" ")}` : "",
    f.cardNextStep ? `Card next step: ${f.cardNextStep}` : "",
    f.biltMember != null ? `Has a Bilt account: ${f.biltMember ? "yes" : "no"}` : "",
    f.invitesJoined != null ? `Friends who joined through their invite link: ${f.invitesJoined}` : "",
    f.housingReferrals?.length
      ? `Housing referrals: ${f.housingReferrals.map((r) => `${r.property} (${r.accepted ? "accepted" : "waiting"})`).join("; ")}`
      : f.signedIn
        ? "Housing referrals: none yet."
        : "",
    f.rentDay ? `Next Bilt Rent Day: ${f.rentDay.date}. Rent Day member offers and events: ${f.rentDay.offers.join("; ") || "none listed"}` : "",
    `Partner deals near campus (examples): ${f.partnerDeals.join("; ") || "none near this school yet"}`,
    `Restaurants on Bilt near campus: ${f.restaurants.join("; ") || "none found"}`,
    `Bilt card perks: ${f.perks.join("; ") || "none"}`,
    "</facts>",
  ];
  const sections = [factLines.filter(Boolean).join("\n")];
  const past = history.slice(-MAX_HISTORY_TURNS);
  if (past.length) {
    // Both sides are redacted: the history comes from the client, so an "assistant" turn is only as trusted as the student's.
    const chat = past.map((t) => `${t.role === "user" ? "Student" : "Concierge"}: ${redact(t.text)}`);
    sections.push(["<conversation_so_far>", ...chat, "</conversation_so_far>"].join("\n"));
  }
  sections.push(`Student question: ${redact(question)}`);
  return sections.join("\n\n");
}

/** Keeps only well-formed turns, each at most 1,000 characters. */
export function cleanHistory(input: unknown): ChatTurn[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((t): t is ChatTurn => !!t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string" && t.text.trim() !== "")
    .slice(-MAX_HISTORY_TURNS)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 1000) }));
}

type Location = { city: string; region: string; country: string; timezone: string };
const LOCATIONS: Record<string, Location> = {
  nyu: { city: "New York", region: "New York", country: "US", timezone: "America/New_York" },
  "rutgers-nb": { city: "New Brunswick", region: "New Jersey", country: "US", timezone: "America/New_York" },
};

const factNames = (facts: ConciergeFacts) =>
  Object.entries(facts)
    .filter(([, v]) => v != null && !(Array.isArray(v) && v.length === 0))
    .map(([k]) => k)
    .join(", ");

/** The Langfuse trace for a question that stopped before the model was asked (switched off, over a limit, a failed read). */
export function traceUnanswered(question: string, sessionHash: string, start: number, toolSpans: Span[], reason: string) {
  void sendTrace({
    name: "concierge",
    start,
    end: Date.now(),
    error: true,
    attributes: {
      "langfuse.trace.name": "concierge",
      "langfuse.session.id": sessionHash,
      "langfuse.trace.input": redact(question),
      "langfuse.trace.output": reason,
      "langfuse.observation.input": redact(question),
      "langfuse.observation.output": reason,
    },
    children: toolSpans,
  });
}

let client: Anthropic | undefined;

export async function askConcierge(
  facts: ConciergeFacts,
  question: string,
  sessionHash: string,
  deps: ToolDeps,
  toolSpans: Span[] = [],
  history: ChatTurn[] = [],
): Promise<{ answer: string; cards: ConciergeCard[]; ms: number; searches: number; inputTokens: number; outputTokens: number; toolCalls: number }> {
  client ??= new Anthropic();
  const user = buildUserTurn(facts, question, history);
  const loc = facts.partnerArea ? LOCATIONS[facts.partnerArea] : undefined; // other schools: no location, the search names the school
  const webSearch = {
    type: "web_search_20260318" as const,
    name: "web_search" as const,
    max_uses: MAX_SEARCHES,
    ...(loc ? { user_location: { type: "approximate" as const, ...loc } } : {}),
  };
  const start = Date.now();
  let answer = "";
  let cards: ConciergeCard[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let stop: string | null | undefined;
  let searches = 0;
  let toolCalls = 0;
  let error = false;

  const run = async (withSearch: boolean) => {
    cards = [];
    const messages: Anthropic.MessageParam[] = [{ role: "user", content: user }];
    let parts: string[] = [];
    let container: string | undefined;
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await client!.messages.create({
        model: CONCIERGE_MODEL,
        max_tokens: 8000,
        output_config: { effort: EFFORT },
        system: SYSTEM,
        tools: withSearch ? [...TOOLS, webSearch] : TOOLS,
        messages,
        ...(container ? { container } : {}),
      } as Anthropic.MessageCreateParamsNonStreaming);
      inputTokens += res.usage.input_tokens;
      outputTokens += res.usage.output_tokens;
      stop = res.stop_reason;
      searches += res.usage.server_tool_use?.web_search_requests ?? 0;
      container = (res as { container?: { id?: string } | null }).container?.id ?? container;
      if (res.stop_reason === "refusal") return "I can't help with that one. Try asking about your card, rent, referrals or deals near campus.";
      parts.push(res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
      if (res.stop_reason !== "pause_turn" && res.stop_reason !== "tool_use") break;
      messages.push({ role: "assistant", content: res.content });
      if (res.stop_reason === "pause_turn") continue; // a server-side web search paused; resume it
      // Run this round's tool calls together and send every result back in one message.
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      toolCalls += calls.length;
      const results = await Promise.all(
        calls.map(async (call): Promise<Anthropic.ToolResultBlockParam> => {
          const t0 = Date.now();
          let content: string;
          let failed = false;
          try {
            content = await runTool(call.name, call.input as Record<string, unknown>, deps, cards);
          } catch (e) {
            failed = true;
            content = e instanceof Error ? e.message : "That didn't work.";
          }
          // Only the tool's name and timing go to Langfuse, never its input or result.
          toolSpans.push({ name: `tool.${call.name}`, start: t0, end: Date.now(), error: failed, attributes: { "langfuse.observation.type": "tool" } });
          return { type: "tool_result", tool_use_id: call.id, content, ...(failed ? { is_error: true } : {}) };
        }),
      );
      messages.push({ role: "user", content: results });
      parts = []; // text before a tool call was a progress note, not the answer
    }
    return parts.join("").trim();
  };

  try {
    try {
      answer = await run(true);
    } catch (e) {
      // If web search isn't enabled for this API key or organization, answer without it.
      if (e instanceof Anthropic.BadRequestError || e instanceof Anthropic.PermissionDeniedError) {
        console.warn(`concierge: request rejected with web search (HTTP ${e.status}); retrying without it`);
        answer = await run(false);
      } else {
        throw e;
      }
    }
    if (!answer) answer = cards.length ? "Here you go:" : "Sorry, I didn't catch that. Could you ask again in a different way?";
    // The same card twice (a tool called twice) shows once.
    cards = cards.filter((card, i) => cards.findIndex((o) => JSON.stringify(o) === JSON.stringify(card)) === i);
    return { answer, cards, ms: Date.now() - start, searches, inputTokens, outputTokens, toolCalls };
  } catch (e) {
    error = true;
    throw e;
  } finally {
    const end = Date.now();
    // Langfuse's copy of the answer has every digit masked: an answer can restate the student's points, score or limit.
    const output = answer ? redact(answer).replace(/\d/g, "#") : "error: the model call failed";
    void sendTrace({
      name: "concierge",
      start,
      end,
      error,
      attributes: {
        "langfuse.trace.name": "concierge",
        "langfuse.session.id": sessionHash,
        "langfuse.trace.input": redact(question),
        "langfuse.trace.output": output,
        "langfuse.observation.input": redact(question),
        "langfuse.observation.output": output,
        campus: facts.campus,
      },
      children: [
        ...toolSpans,
        {
          name: "anthropic.messages.create",
          start,
          end,
          error,
          attributes: {
            "langfuse.observation.type": "generation",
            "gen_ai.system": "anthropic",
            "gen_ai.request.model": CONCIERGE_MODEL,
            "gen_ai.usage.input_tokens": inputTokens,
            "gen_ai.usage.output_tokens": outputTokens,
            "gen_ai.response.finish_reasons": stop ?? "error",
            "web_search.requests": searches,
            // The question and the names of the facts the model had; their values (points, score, card) stay out of Langfuse.
            "langfuse.observation.input": redact(question),
            "concierge.facts": factNames(facts),
            "langfuse.observation.output": output,
          },
        },
      ],
    });
  }
}
