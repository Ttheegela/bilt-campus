// Load test for the Bilt Campus API, run against a LOCAL `netlify dev` in recorded Bilt mode only.
//
//   1. Start a stub model so the concierge costs nothing:   node scripts/load-test.mjs stub-model
//   2. Start the API with recorded Bilt data and the stub:
//        BILT_MODE=recorded ANTHROPIC_API_KEY=stub ANTHROPIC_BASE_URL=http://127.0.0.1:8787 \
//        LANGFUSE_PUBLIC_KEY= LANGFUSE_SECRET_KEY= netlify dev --port 8899
//   3. Run:  BASE=http://localhost:8899 node scripts/load-test.mjs
//
// Options (env): BASE, DURATION (seconds per run, default 30), CONNECTIONS (default "100,250,500"),
// ONLY (comma-separated target names), SERVER_PID (samples that process's RSS during each run),
// OUT (write raw results as JSON).
// Refuses any host other than localhost, and stops if the server reports live Bilt data.
import autocannon from "autocannon";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";

if (process.argv[2] === "stub-model") {
  // Answers like the Messages API after ~600 ms, roughly a short Haiku reply.
  const port = Number(process.env.STUB_PORT ?? 8787);
  let n = 0;
  createServer((req, res) => {
    req.resume().on("end", () =>
      setTimeout(() => {
        n++;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            id: `msg_stub_${n}`,
            type: "message",
            role: "assistant",
            model: "claude-haiku-5-5",
            content: [{ type: "text", text: "Stub answer for load testing." }],
            stop_reason: "end_turn",
            stop_sequence: null,
            usage: { input_tokens: 1200, output_tokens: 12 },
          }),
        );
      }, 600),
    );
  }).listen(port, "127.0.0.1", () => console.log(`stub model on http://127.0.0.1:${port} (600 ms per answer)`));
} else {
  await main();
}

async function main() {
  const BASE = process.env.BASE ?? "http://localhost:8899";
  const host = new URL(BASE).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) throw new Error(`Refusing to load-test ${host}: local only.`);
  const DURATION = Number(process.env.DURATION ?? 30);
  const CONNECTIONS = (process.env.CONNECTIONS ?? "100,250,500").split(",").map(Number);
  const ONLY = process.env.ONLY?.split(",");

  const health = await (await fetch(`${BASE}/api/health`)).json();
  if (health.biltMode !== "recorded") throw new Error(`Server is in ${health.biltMode} Bilt mode. Restart it with BILT_MODE=recorded.`);

  // One onboarded student with a card, for GET /api/me.
  const cookie = await onboard(BASE);
  // Warm the school-search cache once so the load hits our cache, not the free Photon geocoder.
  const warm = await fetch(`${BASE}/api/schools?q=rut`);
  console.log(`school search warm-up: HTTP ${warm.status}`);

  let n = 0;
  const startBody = () => JSON.stringify({ displayName: `Load${++n}`, campus: "nyu", acceptPrivacyNotice: true });
  const targets = [
    { name: "GET /api/health", path: "/api/health" },
    { name: "GET /api/deals", path: "/api/deals?campus=nyu" },
    { name: "GET /api/schools?q=rut", path: "/api/schools?q=rut" },
    {
      name: "POST /api/onboarding/start",
      path: "/api/onboarding/start",
      // autocannon applies setupRequest only inside `requests`.
      requests: [{ method: "POST", headers: { "content-type": "application/json" }, setupRequest: (r) => ({ ...r, body: startBody() }) }],
    },
    { name: "GET /api/me", path: "/api/me", headers: { cookie } },
    // Writes 8 rent-history rows (ON CONFLICT DO NOTHING) on every GET.
    { name: "GET /api/passport", path: "/api/passport", headers: { cookie } },
  ].filter((t) => !ONLY || ONLY.includes(t.name));

  const results = [];
  for (const t of targets) {
    for (const connections of CONNECTIONS) {
      results.push(await run(BASE, t, { connections, duration: DURATION }));
      await new Promise((r) => setTimeout(r, 3000)); // let the server settle between runs
    }
  }

  // Concierge: at most 20 connections and a few dozen requests. The limit is 20 questions an hour per student, so the
  // 60 requests rotate over 3 students. (Rotating X-Forwarded-For doesn't help under netlify dev: its proxy replaces it.)
  if (!ONLY || ONLY.includes("POST /api/concierge")) {
    const cookies = [cookie, await onboard(BASE, false), await onboard(BASE, false)];
    let v = 0;
    results.push(
      await run(
        BASE,
        {
          name: "POST /api/concierge",
          path: "/api/concierge",
          requests: [
            {
              method: "POST",
              setupRequest: (r) => ({
                ...r,
                headers: { "content-type": "application/json", cookie: cookies[v++ % cookies.length] },
                body: JSON.stringify({ question: "What deals are near campus?" }),
              }),
            },
          ],
        },
        { connections: 20, amount: 60 },
      ),
    );
  }

  console.log("\n| Endpoint | Conns | Requests | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Non-2xx | Errors | Timeouts | Peak RSS MB |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of results) {
    console.log(
      `| ${r.name} | ${r.connections} | ${r.requests} | ${r.rps} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.max} | ${r.non2xx} ${fmtCodes(r.codes)} | ${r.errors} | ${r.timeouts} | ${r.peakRssMb ?? "-"} |`,
    );
  }
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(results, null, 2));
}

async function onboard(BASE, withCard = true) {
  const post = (path, body, cookie) =>
    fetch(`${BASE}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const start = await post("/api/onboarding/start", { displayName: "LoadMe", campus: "nyu", acceptPrivacyNotice: true });
  if (!start.ok) throw new Error(`setup: onboarding/start returned ${start.status} (main limits starts to 30 an hour per IP)`);
  const cookie = start.headers.get("set-cookie").split(";")[0];
  if (!withCard) return cookie;
  await post("/api/onboarding/status", { status: "student_visa" }, cookie);
  await post("/api/onboarding/documents", { sampleSet: "f1-student" }, cookie);
  await post("/api/consents", { type: "deposit_pledge", accepted: true }, cookie);
  const card = await (await post("/api/card/apply", { depositCents: 50000, hasIndependentIncome: true }, cookie)).json();
  if (card.status !== "approved") throw new Error(`setup: card not approved: ${JSON.stringify(card)}`);
  return cookie;
}

function pct(sorted, p) {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] : 0;
}
function fmtCodes(codes) {
  const bad = Object.entries(codes).filter(([c]) => !c.startsWith("2"));
  return bad.length ? `(${bad.map(([c, k]) => `${c}x${k}`).join(", ")})` : "";
}

function rssMb(pid) {
  try {
    // RSS of the process and its children (netlify dev runs the function in a child).
    const out = execFileSync("ps", ["-A", "-o", "pid=,ppid=,rss="], { encoding: "utf8" });
    const rows = out.trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const tree = new Set([Number(pid)]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const [p, pp] of rows) if (tree.has(pp) && !tree.has(p)) tree.add(p), (grew = true);
    }
    return Math.round(rows.filter(([p]) => tree.has(p)).reduce((s, [, , rss]) => s + rss, 0) / 1024);
  } catch {
    return undefined;
  }
}

async function run(BASE, target, opts) {
  const { name, path, ...req } = target;
  const latencies = [];
  const codes = {};
  let peak = 0;
  const sampler = process.env.SERVER_PID ? setInterval(() => (peak = Math.max(peak, rssMb(process.env.SERVER_PID) ?? 0)), 1000) : undefined;
  process.stdout.write(`${name} x${opts.connections} ... `);
  const inst = autocannon({ url: `${BASE}${path}`, timeout: 10, ...req, ...opts });
  inst.on("response", (_c, status, _b, ms) => {
    latencies.push(ms);
    codes[status] = (codes[status] ?? 0) + 1;
  });
  const r = await inst;
  clearInterval(sampler);
  latencies.sort((a, b) => a - b);
  const out = {
    name,
    connections: opts.connections,
    requests: latencies.length,
    rps: Math.round(r.requests.average),
    p50: Math.round(pct(latencies, 50)),
    p95: Math.round(pct(latencies, 95)),
    p99: Math.round(pct(latencies, 99)),
    max: Math.round(latencies.at(-1) ?? 0),
    non2xx: r.non2xx,
    codes,
    errors: r.errors,
    timeouts: r.timeouts,
    peakRssMb: sampler ? peak : undefined,
  };
  console.log(`${out.rps} req/s, p95 ${out.p95} ms, non-2xx ${out.non2xx}, errors ${out.errors}, timeouts ${out.timeouts}`);
  return out;
}
