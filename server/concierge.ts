// Campus concierge. The model gets facts the code already computed (card reasons, rent count, deals near campus,
// Bilt perks) and the student's redacted question. It never sees names, documents, status or ids, has no tools,
// and cannot change any decision: it only explains and suggests.
import Anthropic from "@anthropic-ai/sdk";
import { redact } from "./redact.ts";
import { sendTrace, type Span } from "./tracing.ts";

export const CONCIERGE_MODEL = "claude-haiku-5-5"; // fast model for a short answer on tap

export interface ConciergeFacts {
  campus: string;
  cardReasons: string[];
  cardNextStep?: string;
  onTimeRentMonths: number;
  partnerDeals: string[];
  restaurants: string[];
  perks: string[];
}

const SYSTEM = `You are the Bilt Campus concierge inside the Bilt app, helping a college student.
Answer in 2-4 short sentences, plain words, no markdown headings.
Use only the facts provided. If the answer isn't in the facts, say you don't know and point to the right tab (Home, Deals, Rent and credit, Card, Rental Passport).
You never make or change credit, limit or eligibility decisions. When asked about the card, explain the reasons exactly as given.
Never ask for or repeat personal details (names, document numbers, status, account numbers).
Partner businesses are demo samples; say "sample partner" when you mention one.`;

export function buildUserTurn(facts: ConciergeFacts, question: string): string {
  return [
    "<facts>",
    `Campus: ${facts.campus}`,
    `On-time rent months on Bilt: ${facts.onTimeRentMonths}`,
    facts.cardReasons.length ? `Secured card decision reasons: ${facts.cardReasons.join(" ")}` : "Secured card: not applied yet.",
    facts.cardNextStep ? `Card next step: ${facts.cardNextStep}` : "",
    `Partner deals near campus: ${facts.partnerDeals.join("; ") || "none"}`,
    `Restaurants on Bilt near campus: ${facts.restaurants.join("; ") || "none"}`,
    `Bilt card perks: ${facts.perks.join("; ")}`,
    "</facts>",
    "",
    `Student question: ${redact(question)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

let client: Anthropic | undefined;

export async function askConcierge(facts: ConciergeFacts, question: string, sessionHash: string, toolSpans: Span[] = []): Promise<{ answer: string; ms: number }> {
  client ??= new Anthropic();
  const user = buildUserTurn(facts, question);
  const start = Date.now();
  let answer = "";
  let usage: Anthropic.Usage | undefined;
  let stop: string | null | undefined;
  let error = false;
  try {
    const res = await client.messages.create({
      model: CONCIERGE_MODEL,
      max_tokens: 1024,
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
    usage = res.usage;
    stop = res.stop_reason;
    answer =
      res.stop_reason === "refusal"
        ? "I can't help with that one. Try asking about your card, rent or deals near campus."
        : res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return { answer, ms: Date.now() - start };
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
            "langfuse.observation.input": user,
            "langfuse.observation.output": answer,
          },
        },
      ],
    });
  }
}
