# QA bug list

Found on branch `qa/tests` against main at `4aa8bf0`; statuses checked against main at `b87e86f`. Each bug has a test in `server/qa-*.test.ts` marked
`todo: "BUG-NN ..."`, so the suite stays green while the bug is open. When a fix lands, remove the `todo` and
the test has to pass.

Status values: **open** (sent to the developer session), **fixed** (test passes with `todo` removed), **won't fix**.

| ID | Severity | Area | Summary | Where | Test | Status |
|---|---|---|---|---|---|---|
| BUG-01 | High | Privacy | Signed-out concierge prompt contains the member's points, Bilt Cash, credit score and on-time rent months, right under "Not signed in yet: account facts are unknown". In live mode these are the real account's numbers. | `server/app.ts:615-620`, `server/concierge.ts:79-82` | qa-concierge: "the model gets no points, Bilt Cash, credit score, rent or card data" | fixed in 23d8962 (test passes, todo removed) |
| BUG-02 | High | Privacy | The Langfuse generation span's `langfuse.observation.input` is the whole prompt, so every trace holds points, credit score, Bilt Cash and card reasons. | `server/concierge.ts:224` | qa-concierge: "the trace holds no points or credit score" | fixed in 2aa95c7 (test passes; confirmed in real Langfuse, docs/qa/langfuse-check.txt) |
| BUG-03 | Medium | Card | `POST /api/card/apply` with a negative or huge deposit (-50000, 3000000000, 1e308) returns 500. The decline is correct, but the raw deposit is stored, so the `deposit_cents >= 0` check or the int4 range fails. | `server/app.ts:360` | qa-api: "negative or huge deposits are declined, not a 500" | fixed in c378fdb (test passes, todo removed) |
| BUG-04 | Medium | API | A non-UUID item or share id in the path (`/api/passport/items/x/dispute`, `DELETE /api/passport/shares/x`) reaches Postgres, which raises 22P02, and the API returns 500. | `server/app.ts:452`, `:473` | qa-api: "malformed ids in paths are a 4xx, never a 500" | fixed in c378fdb (test passes, todo removed) |
| BUG-05 | Low | API | A request body over 32 KB returns 500 instead of 413, because `app.onError` turns the body limit's `HTTPException` into a 500. | `server/app.ts:81` | qa-api: "a body over 32 KB is refused with 413" | fixed in c378fdb (test passes, todo removed) |
| BUG-06 | Low | Card UI | After an approved card, a declined re-application makes `/api/me` show "declined" (it reads the latest row) while `/api/card/status` still shows the open approved card. | `server/app.ts:392` | qa-api: "... /api/me and /api/card/status agree" | fixed in c378fdb (test passes, todo removed) |
| BUG-07 | Medium | Cost/abuse | The concierge hourly limit for signed-out visitors is keyed on the client-supplied `X-Forwarded-For`, so a new header value resets it (0 of 25 requests limited, in-process). Through `netlify dev` the proxy overwrites XFF, so it doesn't reproduce there (42 of 60 limited, one shared bucket). Production depends on whether Netlify's edge overwrites or appends XFF; not checked, since production was off-limits. Keying on `clientIp()` is safe either way. | `server/app.ts:560` | qa-concierge: "a signed-out visitor can't reset the hourly limit..." | fixed in 23d8962 (limiter keys on clientIp(), returns 429; test passes) |
| BUG-08 | Low | Privacy | Redaction gaps. The phone rule runs before the document rule, so `S00000000000000` (the sample license) becomes `S0000[phone]` and `000123456789` becomes `00[phone]`. Dates of birth (`2004-08-12`) are kept. Names are kept too (documented limit). | `server/redact.ts:5-12` | qa-redact: two todo tests | fixed in c378fdb (test passes, todo removed) |
| BUG-09 | Medium (live mode) | Privacy | `/api/bilt/*` echoes any `Origin` in `Access-Control-Allow-Origin`. In live mode, any website open in a browser on the laptop can read the member's live data from `localhost:8888`, because live access is decided by source IP. | `server/app.ts:75` | qa-concierge: "a random website can't read Bilt member data cross-origin" | fixed in 2427a6e (allow-list; test passes) |
| BUG-10 | Medium (demo) | Regression | Since 2427a6e, the web Live toggle always shows recorded data. Live reads go to the laptop with `credentials: "omit"`, `/api/bilt/*` now needs a session, so the laptop returns 401, and `get()` quietly falls back to the recording. | `src/lib/api.ts:42`, `:61-66`; `server/app.ts` (`requireStudent` on `/api/bilt/*`) | code reading only; live mode is out of bounds for QA | fixed in c378fdb by removing the web Live toggle (live data now only via the server's own mode) |

| BUG-11 | Medium | Data | A double tap on "Open my card" (5 parallel applies) left **3 approved cards** for one student. The close-then-insert isn't atomic, and no unique index stops it. | `server/app.ts` card/apply; schema (issue #18 item 2, repro added there for Praveer) | qa-api: "parallel applications (double tap) still leave one approved card" | fixed in bc48b98 (test passes, todo removed) |
| BUG-12 | Medium | Privacy (UI) | After "Delete my data", Explore kept showing the deleted student ("Curated for you, Jordan", documents and card Done). `useApi` kept stale data on a 401 while the tab stayed mounted. | `src/lib/api.ts:60`, `:76` | e2e walk, `docs/qa/screens/*-20-after-delete.png` | fixed in c76ccb6 (walk shows signed-out Explore) |
| BUG-13 | Medium (if on deploys) | Routing | Every deep link (`/join`, `/deals`, `/concierge`, `/shared/<token>`, `/restaurant/<id>`) returns 404 under `netlify dev` (the shared `:8888` server too). The `[[redirects]]` in `netlify.toml` aren't applied there. On a deploy, invite and Rental Passport share links would break. | `netlify.toml` | `curl` on each path; see `docs/qa/e2e.md` | dev-only: the developer reports deploys honor the redirects (curl on bilt-campus.netlify.app returned 200 for /home, /deals, /concierge, /onboarding and others before the site went private); not re-checked by QA |
| BUG-14 | Low | UI | Signed-out Explore showed "Couldn't load your Bilt data. Retry" to every new visitor (`/api/bilt/home` returns 401 since 2427a6e). | `src/app/(tabs)/index.tsx:228` | e2e walk | fixed in c76ccb6 |
| BUG-15 | Low | Privacy | Names a student types into the concierge ("I'm Priya...") reach the model and Langfuse; `redact()` doesn't catch names (a documented limit). | `server/redact.ts` | `docs/qa/langfuse-check.txt` | fixed in b87e86f (self-introduced names redacted; confirmed in real Langfuse) |

## Observations (not filed as bugs)

- Every student sees the same single Bilt member's data, including the 8 on-time rent months used in every card
  decision. This is intentional for the demo; say so in the Devpost write-up. (Since 2427a6e, `/api/bilt/*` needs
  a session.)
- `POST /api/onboarding/start` is limited per client IP: 30 an hour in 2427a6e, raised to 150 in c378fdb after the
  QA note that a whole venue Wi-Fi shares one NAT IP.
- Withdrawing the `privacy_notice` consent blocks nothing. The student keeps using the app.
- The concierge limiter (`asked` map) and the school-search cache never evict old keys, so memory grows with every
  distinct visitor or query. Small at hackathon scale. See `docs/load-test.md`.
