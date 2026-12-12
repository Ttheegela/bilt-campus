// Strips personal data from free text before it goes to the LLM or Langfuse.
// ponytail: pattern-based, catches identifiers (emails, phones, document/card/account numbers, SSNs) but not names
// in free text; the UI asks students not to type personal details. Upgrade path: a PII detection service.
const RULES: [RegExp, string][] = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[ssn]"],
  [/\bN\d{10}\b/gi, "[sevis-id]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[card-number]"],
  [/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g, "[phone]"],
  [/\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d{4})[A-Z0-9]{6,12}\b/gi, "[document-number]"],
  [/\b\d{6,}\b/g, "[number]"],
];

export function redact(text: string): string {
  return RULES.reduce((t, [re, label]) => t.replace(re, label), text);
}
