# Bilt Member MCP latency

Measured 2026-12-12T23:37:43.826Z from the demo laptop, 3 calls per tool, after one sign-in. Milliseconds.

| Tool | Median | Max | Result |
|---|---|---|---|
| `get_loyalty_user` | 187 | 428 | ok |
| `list_my_leases` | 101 | 151 | ok |
| `get_payment_history_v3` | 327 | 335 | ok |
| `get_rent_credit_balance` | 118 | 118 | ok |
| `get_user_credit_score` | 295 | 399 | ok |
| `get_bilt_card_account_summary` | 678 | 913 | ok |
| `get_offers` | 494 | 531 | ok |
| `get_referral_summary` | 122 | 286 | ok |
| `omnisearch` | 869 | 1054 | ok |
| `get_reservation_availability` | 340 | 476 | ok |

Screens never wait on these directly: the server caches live answers for 60 s and falls back to recorded data after 4 s.
