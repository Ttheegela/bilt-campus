// Campus concierge. The model gets facts the code already computed (card reasons, rent, points, the student's
// invite link and referrals, deals, Rent Day, Bilt perks), a map of the app, the last few turns of the chat, and the
// student's redacted question. It never sees names, documents, immigration status or ids, and cannot change any
// decision: it explains, suggests, and links. For public local information (events near campus, opening hours) it
// may run a capped web search; it never puts the student's details into a search.
import Anthropic from "@anthropic-ai/sdk";
import { redact } from "./redact.ts";
import { sendTrace, type Span } from "./tracing.ts";

export const CONCIERGE_MODEL = "claude-haiku-5-5"; // fast model for a short answer on tap
const MAX_SEARCHES = 2;
const MAX_RESUMES = 2; // pause_turn continuations of a server-side search turn
export const MAX_HISTORY_TURNS = 6;

export interface ConciergeFacts {
  signedIn?: boolean;
  campus: string;
  campusArea?: string;
  today?: string;
  cardStatus?: string;
  cardReasons: string[];
  cardNextStep?: string;
  onTimeRentMonths: number;
  rentReporting?: boolean;
  points?: number;
  tier?: string;
  biltCashCents?: number;
  creditScore?: { score: number; rating: string };
  rentDay?: { date: string; offers: string[] };
  biltMember?: boolean;
  inviteLink?: string;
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

const APP_MAP = `How the Bilt Campus app is organized (use these exact names when pointing somewhere):
- Explore (first tab): benefits near campus, quick links, the "Invite friends" card.
- Home and rent: "My rent" (opt in to rent reporting, credit score, rent payment history) and "Rental Passport" (on-time rent record, share a link with a landlord, dispute any item).
- Campus deals: sample partner deals by campus (NYU or Rutgers), the Coffee Pass bought with Bilt Checkout, and restaurants to book through Bilt for points.
- Points: balance and card perks; the "Refer" section has "Invite friends" (a link for other students to join Bilt Campus) and "Moving out? Refer a Bilt member" (housing referral: pass your place to a friend who already has Bilt; both must be Bilt members); the "Rate" section rates a property manager with two yes/no questions.
- Wallet: the secured Bilt Blue card (apply or finish setting up, see the reasons for the limit), the card ladder, and "Delete my data".
- Account (tap the points pill at the top): status, points, campus, Rental Passport, Refer a friend, Your data.
- New users start with "Join as a student" and search for their school; international students use a passport and I-20, no SSN. Bilt Campus is for students only.`;

const SYSTEM = `You are the Bilt Campus concierge inside the Bilt app, helping college students with rent, credit, their secured Bilt card, referrals, and life near campus.

Style: friendly and direct. Answer the actual question first. 2-5 short sentences, or up to 4 short "- " bullets for lists. Plain text only: no markdown headings, no bold, no tables. When you give a link, write the full URL by itself (never inside brackets or parentheses).

What you know:
- <facts> are this student's real app data, computed by the app. Use them confidently and specifically (numbers, dates, names of deals). If a fact is missing, say so briefly and point to the exact place in the app.
- The app map at the end is accurate; never mention tabs or screens that aren't in it.
- <conversation_so_far> is earlier in this chat; use it for follow-ups like "that" or "the link".

Referrals: if the student wants to refer or invite someone, give their invite link from the facts and say it's for other students. For passing on an apartment, explain the housing referral in Points > Refer and that both people must be Bilt members. Rewards are paid by Bilt, never by a landlord.

Web search: you may search the web only for public, local, time-sensitive information the facts can't answer (events near campus this week, opening hours, campus news). Keep searches about the place and topic, never about the student: no names, numbers, status or account details in a search. Say briefly what you found and where it's from. Bilt's own Rent Day events are in the facts; prefer them for Bilt events.

Limits: you never make or change credit, limit or eligibility decisions; explain card reasons exactly as given. Never ask for or repeat personal details (names, document numbers, immigration status, account numbers). Partner businesses are demo samples; call them "sample partner". If a question has nothing to do with Bilt, rent, money, or campus life, answer briefly and steer back.

${APP_MAP}`;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export function buildUserTurn(facts: ConciergeFacts, question: string, history: ChatTurn[] = []): string {
  const f = facts;
  const factLines = [
    "<facts>",
    f.today ? `Today: ${f.today}` : "",
    f.signedIn === undefined ? "" : f.signedIn ? "The student is signed in." : 'Not signed in yet: account facts are unknown; to start, tap "Join as a student" on Explore.',
    `Campus: ${f.campus}${f.campusArea ? ` (${f.campusArea})` : ""}`,
    f.points != null ? `Bilt points: ${f.points.toLocaleString("en-US")}${f.tier ? `, ${f.tier}` : ""}` : "",
    f.biltCashCents != null ? `Bilt Cash: ${usd(f.biltCashCents)}` : "",
    f.creditScore ? `Credit score: ${f.creditScore.score} (${f.creditScore.rating})` : "",
    `On-time rent months on Bilt: ${f.onTimeRentMonths}`,
    f.rentReporting != null ? `Rent reporting to credit bureaus: ${f.rentReporting ? "on" : "off (opt in under Home and rent > My rent)"}` : "",
    f.cardStatus ? `Secured Bilt Blue card: ${f.cardStatus}` : "Secured Bilt Blue card: not applied yet (Wallet > Finish setting up).",
    f.cardReasons.length ? `Card decision reasons: ${f.cardReasons.join(" ")}` : "",
    f.cardNextStep ? `Card next step: ${f.cardNextStep}` : "",
    f.biltMember != null ? `Has a Bilt account: ${f.biltMember ? "yes" : "no"}` : "",
    f.inviteLink ? `Student's invite link (for other students): ${f.inviteLink}` : "",
    f.invitesJoined != null ? `Friends who joined through it: ${f.invitesJoined}` : "",
    f.housingReferrals?.length
      ? `Housing referrals: ${f.housingReferrals.map((r) => `${r.property} (${r.accepted ? "accepted" : "waiting"})`).join("; ")}`
      : f.signedIn
        ? "Housing referrals: none yet."
        : "",
    f.rentDay ? `Next Bilt Rent Day: ${f.rentDay.date}. Rent Day member offers and events: ${f.rentDay.offers.join("; ") || "none listed"}` : "",
    `Sample partner deals near campus: ${f.partnerDeals.join("; ") || "none"}`,
    `Restaurants on Bilt near campus: ${f.restaurants.join("; ") || "none"}`,
    `Bilt card perks: ${f.perks.join("; ") || "none"}`,
    "</facts>",
  ];
  const sections = [factLines.filter(Boolean).join("\n")];
  const past = history.slice(-MAX_HISTORY_TURNS);
  if (past.length) {
    // Student turns are redacted again here; the concierge's own earlier answers never contained personal data.
    const chat = past.map((t) => `${t.role === "user" ? "Student" : "Concierge"}: ${t.role === "user" ? redact(t.text) : t.text}`);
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
  NYU: { city: "New York", region: "New York", country: "US", timezone: "America/New_York" },
  Rutgers: { city: "New Brunswick", region: "New Jersey", country: "US", timezone: "America/New_York" },
};

let client: Anthropic | undefined;

export async function askConcierge(
  facts: ConciergeFacts,
  question: string,
  sessionHash: string,
  toolSpans: Span[] = [],
  history: ChatTurn[] = [],
): Promise<{ answer: string; ms: number; searches: number }> {
  client ??= new Anthropic();
  const user = buildUserTurn(facts, question, history);
  const loc = LOCATIONS[facts.campus];
  const webSearch = {
    type: "web_search_20260318" as const,
    name: "web_search" as const,
    max_uses: MAX_SEARCHES,
    ...(loc ? { user_location: { type: "approximate" as const, ...loc } } : {}),
  };
  const start = Date.now();
  let answer = "";
  let usage: Anthropic.Usage | undefined;
  let stop: string | null | undefined;
  let searches = 0;
  let error = false;

  const run = async (withSearch: boolean) => {
    const messages: Anthropic.MessageParam[] = [{ role: "user", content: user }];
    const parts: string[] = [];
    let container: string | undefined;
    for (let i = 0; i <= MAX_RESUMES; i++) {
      const res = await client!.messages.create({
        model: CONCIERGE_MODEL,
        max_tokens: 1500,
        output_config: { effort: "medium" },
        system: SYSTEM,
        messages,
        ...(withSearch ? { tools: [webSearch] } : {}),
        ...(container ? { container } : {}),
      } as Anthropic.MessageCreateParamsNonStreaming);
      usage = res.usage;
      stop = res.stop_reason;
      searches += res.usage.server_tool_use?.web_search_requests ?? 0;
      container = (res as { container?: { id?: string } | null }).container?.id ?? container;
      if (res.stop_reason === "refusal") return "I can't help with that one. Try asking about your card, rent, referrals or deals near campus.";
      parts.push(res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
      if (res.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: res.content });
    }
    return parts.join("").trim();
  };

  try {
    try {
      answer = await run(true);
    } catch (e) {
      // If web search isn't enabled for this API key or organization, answer from the facts alone.
      if (e instanceof Anthropic.BadRequestError || e instanceof Anthropic.PermissionDeniedError) {
        console.warn(`concierge: web search unavailable (HTTP ${e.status}); answering without it`);
        answer = await run(false);
      } else {
        throw e;
      }
    }
    if (!answer) answer = "Sorry, I didn't catch that. Could you ask again in a different way?";
    return { answer, ms: Date.now() - start, searches };
  } catch (e) {
    error = true;
    throw e;
  } finally {
    const end = Date.now();
    void sendTrace({
      name: "concierge",
      start,
      end,
      error,
      attributes: {
        "langfuse.trace.name": "concierge",
        "langfuse.session.id": sessionHash,
        "langfuse.trace.input": redact(question),
        "langfuse.trace.output": answer,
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
            "gen_ai.usage.input_tokens": usage?.input_tokens ?? 0,
            "gen_ai.usage.output_tokens": usage?.output_tokens ?? 0,
            "gen_ai.response.finish_reasons": stop ?? "error",
            "web_search.requests": searches,
            "langfuse.observation.input": user,
            "langfuse.observation.output": answer,
          },
        },
      ],
    });
  }
}
