// Strips personal data from free text before it goes to the LLM or Langfuse.
// ponytail: pattern-based, catches identifiers (emails, phones, document/card/account numbers, SSNs) but not names
// in free text; the UI asks students not to type personal details. Upgrade path: a PII detection service.
const RULES: [RegExp, string][] = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  // "I'm Priya", "my name is Priya Shah": a capitalized name right after a self-introduction.
  [/\b(I'm|I am|my name is|this is|call me)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g, "$1 [name]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[ssn]"],
  [/\bN\d{10}\b/gi, "[sevis-id]"],
  [/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/g, "[date]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[card-number]"],
  // Document and long numbers before the phone rule, so "S00000000000000" doesn't become "S0000[phone]".
  [/\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d{4})[A-Z0-9]{6,20}\b/gi, "[document-number]"],
  [/\b\d{6,}\b/g, "[number]"],
  [/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g, "[phone]"],
];

export function redact(text: string): string {
  return RULES.reduce((t, [re, label]) => t.replace(re, label), text);
}
