// Minimal OpenTelemetry export to Langfuse: OTLP/HTTP JSON to {LANGFUSE_HOST}/api/public/otel/v1/traces.
// (Langfuse's legacy ingestion API was retired on Langfuse Cloud on Nov 16, 2026.) Callers pass only redacted text.
// Tracing never fails a request: errors are logged and dropped.
import { randomBytes } from "node:crypto";

export interface Span {
  name: string;
  start: number; // epoch ms
  end: number;
  attributes: Record<string, string | number | boolean>;
  error?: boolean;
  children?: Span[];
}

const hex = (n: number) => randomBytes(n).toString("hex");
const ns = (ms: number) => String(BigInt(Math.round(ms)) * 1_000_000n);
const attrs = (o: Record<string, string | number | boolean>) =>
  Object.entries(o).map(([key, v]) =>
    typeof v === "number"
      ? { key, value: Number.isInteger(v) ? { intValue: v } : { doubleValue: v } }
      : typeof v === "boolean"
        ? { key, value: { boolValue: v } }
        : { key, value: { stringValue: v } },
  );

function flatten(span: Span, traceId: string, parentSpanId?: string): unknown[] {
  const spanId = hex(8);
  return [
    {
      traceId,
      spanId,
      ...(parentSpanId ? { parentSpanId } : {}),
      name: span.name,
      kind: 1,
      startTimeUnixNano: ns(span.start),
      endTimeUnixNano: ns(span.end),
      attributes: attrs(span.attributes),
      status: { code: span.error ? 2 : 1 },
    },
    ...(span.children ?? []).flatMap((c) => flatten(c, traceId, spanId)),
  ];
}

export const tracingEnabled = () => !!(process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY);

export async function sendTrace(root: Span): Promise<void> {
  const pk = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const sk = process.env.LANGFUSE_SECRET_KEY?.trim();
  if (!pk || !sk) return;
  const host = process.env.LANGFUSE_HOST?.trim() || "https://us.cloud.langfuse.com";
  try {
    const res = await fetch(`${host}/api/public/otel/v1/traces`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`${pk}:${sk}`).toString("base64")}` },
      body: JSON.stringify({
        resourceSpans: [
          {
            resource: { attributes: attrs({ "service.name": "bilt-campus-api" }) },
            scopeSpans: [{ scope: { name: "bilt-campus" }, spans: flatten(root, hex(16)) }],
          },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.warn(`Langfuse trace rejected: HTTP ${res.status}`);
  } catch (e) {
    console.warn(`Langfuse trace not sent: ${(e as Error).message}`);
  }
}
