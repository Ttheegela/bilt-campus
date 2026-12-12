// Measures the latency of each Bilt Member MCP read tool on the laptop and saves raw responses for scrubbing.
//   node --env-file=.env scripts/bilt-latency.ts
// First run opens the Bilt sign-in in the browser (callback on localhost:45454). Raw responses go to
// fixtures/raw/ (gitignored, personal data); only the timing table is written to docs/bilt-latency.md.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { biltClient, callBiltTool } from "../server/bilt-live.ts";

const RUNS = 3;
const root = join(import.meta.dirname, "..");
const raw = join(root, "fixtures", "raw");
mkdirSync(raw, { recursive: true, mode: 0o700 });

const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const CALLS: [string, Record<string, unknown>][] = [
  ["get_loyalty_user", {}],
  ["list_my_leases", {}],
  ["get_payment_history_v3", {}],
  ["get_rent_credit_balance", {}],
  ["get_user_credit_score", {}],
  ["get_bilt_card_account_summary", {}],
  ["get_offers", {}],
  ["get_referral_summary", {}],
  ["omnisearch", { query: "casual restaurants", location_name: "Greenwich Village, Manhattan", categories: ["DINING"], page_size: 10 }],
  [
    "get_reservation_availability",
    { merchant_catalog_id: "b770e6b3-7532-43da-ae10-85e5b9e06966", start_time: `${tomorrow}T11:00:00`, end_time: `${tomorrow}T22:00:00`, party_size: 2 },
  ],
];

const t0 = performance.now();
await biltClient(true);
console.log(`Connected to Bilt in ${Math.round(performance.now() - t0)} ms`);

const rows: string[] = [];
for (const [name, args] of CALLS) {
  const ms: number[] = [];
  let ok = true;
  for (let i = 0; i < RUNS; i++) {
    const s = performance.now();
    try {
      const data = await callBiltTool(name, args);
      if (i === 0) writeFileSync(join(raw, `${name}.json`), JSON.stringify(data, null, 2), { mode: 0o600 });
    } catch (e) {
      ok = false;
      console.warn(`${name}: ${(e as Error).message}`);
    }
    ms.push(Math.round(performance.now() - s));
  }
  const sorted = [...ms].sort((a, b) => a - b);
  rows.push(`| \`${name}\` | ${sorted[Math.floor(sorted.length / 2)]} | ${sorted.at(-1)} | ${ok ? "ok" : "error"} |`);
  console.log(rows.at(-1));
}

const table = [
  "# Bilt Member MCP latency",
  "",
  `Measured ${new Date().toISOString()} from the demo laptop, ${RUNS} calls per tool, after one sign-in. Milliseconds.`,
  "",
  "| Tool | Median | Max | Result |",
  "|---|---|---|---|",
  ...rows,
  "",
  "Screens never wait on these directly: the server caches live answers for 60 s and falls back to recorded data after 4 s.",
  "",
].join("\n");
writeFileSync(join(root, "docs", "bilt-latency.md"), table);
console.log("\nWrote docs/bilt-latency.md");
process.exit(0);
