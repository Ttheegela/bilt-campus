# Load test

Run Sun Dec 13 2026, 00:15-01:00 ET, on Tarun's laptop (Apple Silicon, Node 24.22), with autocannon from
`scripts/load-test.mjs`. Raw numbers are in `docs/qa/load-results-*.json`.

## Setup

- **API**: `netlify dev` from the `qa/tests` clone on port 8899, in **recorded Bilt mode**. The script checks
  `/api/health` for `"biltMode": "recorded"` and won't start otherwise. It also refuses any host but localhost. Live
  Bilt and production were never touched.
- **Database**: the local Netlify Database that `netlify dev` runs, with migrations 0001-0004. This is PGlite, an
  embedded Postgres in one process, not Neon. It was reset between the two code versions.
- **Concierge**: a stub model (`node scripts/load-test.mjs stub-model`) that answers like the Messages API after
  600 ms. No Anthropic credit was spent, and Langfuse was off for the load runs.
- **School search**: warmed once before the runs, so the load hits our 10-minute cache and not the free Photon geocoder.
- **Shape**: 100, 250 and 500 concurrent connections, 30 s each, with a 10 s request timeout. `GET /api/me` and
  `GET /api/passport` use one onboarded student's cookie, with an approved card. Latency percentiles come from every
  response, not from histogram buckets.
- **Two code versions**: `4aa8bf0` (main when the test started) and `979b7b9` (main after 2427a6e, which added the
  5 s pool timeout, the batched passport insert, the per-IP sign-up limit and the session check on `/api/bilt/*`).
  Routes that 2427a6e didn't change were measured once.

## Results

### 4aa8bf0

| Endpoint | Conns | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| GET /api/health | 100 | 5,563 | 16 | 22 | 58 | 300 | 0 | 0 |
| GET /api/health | 250 | 5,735 | 42 | 52 | 78 | 1,417 | 0 | 0 |
| GET /api/health | 500 | 5,497 | 88 | 110 | 131 | 6,474 | 0 | 0 |
| GET /api/deals | 100 | 4,524 | 21 | 25 | 40 | 238 | 0 | 0 |
| GET /api/deals | 250 | 4,362 | 55 | 72 | 108 | 518 | 0 | 0 |
| GET /api/deals | 500 | 4,321 | 112 | 145 | 165 | 979 | 0 | 0 |
| GET /api/schools?q=rut | 100 | 5,672 | 16 | 21 | 36 | 354 | 0 | 0 |
| GET /api/schools?q=rut | 250 | 5,625 | 43 | 50 | 74 | 1,613 | 0 | 0 |
| GET /api/schools?q=rut | 500 | 5,343 | 90 | 112 | 157 | 6,862 | 0 | 0 |
| POST /api/onboarding/start | 100 | 1,674 | 57 | 66 | 90 | 721 | 0 | 0 |
| POST /api/onboarding/start | 250 | 1,538 | 147 | 178 | 708 | 1,522 | 0 | 0 |
| POST /api/onboarding/start | 500 | 1,544 | 302 | 373 | 1,103 | 1,146 | 0 | 0 |
| GET /api/me | 100 | 1,341 | 73 | 80 | 98 | 372 | 0 | 0 |
| GET /api/me | 250 | 1,280 | 188 | 208 | 472 | 700 | 0 | 0 |
| GET /api/me | 500 | 1,289 | 378 | 412 | 796 | 818 | 0 | 0 |
| GET /api/passport | 100 | 584 | 163 | 190 | 655 | 900 | 0 | 0 |
| GET /api/passport | 250 | 594 | 405 | 484 | 888 | 949 | 0 | 0 |
| GET /api/passport | 500 | 581 | 820 | 928 | 1,484 | 1,513 | 0 | 0 |

### 979b7b9 (after 2427a6e)

| Endpoint | Conns | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| GET /api/me | 100 | 1,253 | 74 | 96 | 252 | 642 | 0 | 0 |
| GET /api/me | 250 | 1,295 | 189 | 210 | 329 | 632 | 0 | 0 |
| GET /api/me | 500 | 1,260 | 385 | 451 | 719 | 827 | 0 | 0 |
| GET /api/passport | 100 | 1,258 | 76 | 90 | 109 | 734 | 0 | 0 |
| GET /api/passport | 200 | 1,244 | 152 | 172 | 657 | 1,020 | 0 | 0 |
| GET /api/passport | 250 | 1,237 | 193 | 223 | 351 | 862 | 0 | 0 |
| GET /api/passport | 500 | 1,218 | 385 | 441 | 1,371 | 1,388 | 0 | 0 |
| GET /api/deals | 200 | 3,875 | 45 | 87 | 153 | 669 | 0 | 0 |
| POST /api/onboarding/start | 100 (10 s) | 4,134 | 22 | 30 | 41 | 639 | 0 | 41,305 x 429 |
| POST /api/concierge (stub model) | 20, 60 requests | 30 | 670 | 706 | 706 | 706 | 0 | 0 |

The concierge run spread its 60 questions over 3 students, because the limit is 20 questions an hour per student. An
earlier anonymous run rotated `X-Forwarded-For` instead, and 42 of its 60 requests got a 409: the `netlify dev`
proxy overwrites XFF, so every anonymous request landed in one bucket (see BUG-07 in `docs/qa/bugs.md`).

Server memory (the whole `netlify dev` process tree: CLI, PGlite and the function) peaked at 1.0-3.2 GB during the
runs and dropped back after them, so there's no sign of a leak. This number says little about the production
function, because most of it is the local database and the CLI.

## What breaks first

Nothing failed. Up to 500 concurrent connections there were **no 5xx, no socket errors and no timeouts** on any
route. What gives first is **latency on the routes that touch the database**: each one hits a fixed throughput
ceiling, and past it requests queue, so p95 grows in step with connections.

| Route type | Ceiling on this laptop | p95 at 500 conns |
|---|---|---|
| No DB (`/api/health`, cached `/api/schools`) | ~5,500 req/s | 110 ms |
| 1 small query (`/api/deals`) | ~4,300 req/s | 145 ms |
| Session + 4 queries (`/api/me`) | ~1,280 req/s | 412-451 ms |
| Session + 8 upserts + 2 queries (`/api/passport`, 4aa8bf0) | ~590 req/s | 928 ms |
| Session + 1 batched upsert + 2 queries (`/api/passport`, main) | ~1,240 req/s | 441 ms |
| 3 inserts + cookie signing (`/api/onboarding/start`) | ~1,540 req/s | 373 ms |
| Concierge, 600 ms model (stub) | ~100 ms of our own time per question | 706 ms |

The ceiling here is the single-process local database, so these are per-instance numbers on a laptop. In production,
each Netlify Server instance has its own `pg.Pool`. The default is 10 connections, and since 2427a6e a waiting request
fails after 5 s instead of queueing forever. Neon's connection limit sits behind that. So under a real spike the first
failure will be **pool waits turning into 5 s errors**, once more than about 10 queries per instance are in flight and
Netlify isn't adding instances fast enough. It won't be CPU or memory. I couldn't measure Neon or Netlify's scaling
without touching production, and the task ruled that out.

For the demo, the numbers are far beyond need: a room of judges is tens of requests a second.

## Fixes I recommend

In order of value for the demo, then for after.

1. **Already done on main**: `connectionTimeoutMillis = 5000` on the pool (fail fast instead of queueing without
   bound), and the batched passport insert, which doubled passport throughput.
2. **Don't write on GET `/api/passport`.** Each page view still upserts every rent month. Sync once when rent history
   changes (or once a day), and make the GET read-only.
3. **Size the pool explicitly** and use Neon's pooled (`-pooler`) connection string for serverless. With many
   instances times 10 connections, the direct compute limit is what runs out.
4. **Cache `partner_deal_state`** for a few seconds. `/api/deals` and every concierge question read it, and it only
   changes on a Whop webhook.
5. **Key the concierge limiter on `clientIp()`** (BUG-07), and cap concurrent model calls per instance (a small
   semaphore). With the real model, 20 students asking at once is 20 parallel Anthropic calls, and their rate limit
   arrives as 502s.
6. **Bound the in-memory maps.** The concierge limiter (`asked`), the sign-up limiter and the school-search cache never
   evict keys. That's fine at demo scale, but in a long-running instance memory grows with every new visitor or query.
   Sweep expired entries now and then.
7. **School search**: concurrent cache misses each call Photon (there's no in-flight dedupe). Store the pending promise
   in the cache so a burst sends one request to Photon.

## How to re-run

```bash
node scripts/load-test.mjs stub-model
```

```bash
BILT_MODE=recorded ANTHROPIC_API_KEY=stub ANTHROPIC_BASE_URL=http://127.0.0.1:8787 netlify dev --port 8899
```

```bash
BASE=http://localhost:8899 node scripts/load-test.mjs
```

Since 2427a6e, sign-ups are limited per IP (150 an hour on main), so a long `POST /api/onboarding/start` run mostly
measures the 429 path. Restart `netlify dev` to reset the limiter before running the walk-throughs.
