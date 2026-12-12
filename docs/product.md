# Bilt Campus: product, tracks and facts (Sat Dec 12, 5:45 PM)

## Event
- eeg/hack @ Bilt, Bilt HQ, 837 Washington St, NYC. Hosts: NYU Stern EEG, Peri, Bilt.
- **Devpost with a 3-minute video by Sun 8:00 AM** (team target 7:00 AM). Judges watch every video 9-10 AM, pick 10-15 teams, visit tables 10-12, awards 12:00. Sunday attendance is required.
- One submission enters any number of tracks.

## Tracks we enter
| Track | Prize | What judges want | Our angle |
|---|---|---|---|
| Bilt | $1,500 | A working slice of a Bilt product that doesn't exist yet, built on the live Bilt Member MCP and Bilt Checkout. Judged by Bilt's CTO and engineers on: (1) a real member problem, (2) how much works end to end, (3) whether Bilt would build it. Bonus: what's missing from the MCP or Checkout. | Students and international students joining Bilt, building credit and saving near campus |
| Grand Prize | $3,500 | Judged by EEG and a guest judge | Same build |
| Best UI/UX | $600 / $400 | Most polished, intuitive experience. Judged by Vert's co-founder and CTO | Onboarding and deals screens |
| Netlify | $500 | Deployed on Netlify and using Netlify Server | App is TypeScript on Netlify Server; deployed copy plays recorded Bilt data |
| Whop | $1,000 / $750 / $250 | A working product on the Whop API with a way to make money | Businesses pay for a "Campus Partner" plan on Whop |
| String | dinner prizes | Use String's stealth browser | Collect public data on real restaurants near NYU and Rutgers |
| Peri | hiring intros | A real problem for a real business you consulted during the event: name the business, person, role and one piece of evidence | Bilt; its CTO faced the same housing problem as an international student |

## The product
Goal: Bilt gets more student members and keeps them longer.

1. **Onboarding.** Ask "citizenship or immigration status" (never "nationality"). U.S. citizens and permanent residents continue as normal. Students on a visa join with passport + I-20 (SEVIS ID read from the I-20) instead of an SSN.
2. **Home and rent.** The student links their home and property manager, as in the Bilt app today. On-time rent builds their credit.
3. **Secured Bilt Blue card (credit builder).** The student deposits money; the credit limit equals the deposit; if they don't pay, the deposit covers it, so nobody loses money. Students start on Bilt Blue, Bilt's free and most-issued card (Bilt's CTO, Sat Dec 12). They can move up to Obsidian or Palladium if eligible and willing to pay the annual fee, through an upgrade option in the app.
4. **Campus deals, like UNiDAYS or Student Beans.** Partner businesses give 2x or 3x Bilt points when students pay with the Bilt card; booking a table gives +0.5x or +1x. Businesses pay for this placement through Whop.
5. **Housing referral and two-way ratings, like Uber.** A student moving out refers a friend to the property manager; both earn Bilt points (paid by Bilt). Tenants rate property managers on repairs and deposit returns; property managers rate tenants on objective items only. Tenant ratings live in a Rental Passport the student owns and shares per application.

Compliance for every feature: `docs/compliance-framework.md`.

## What really runs vs what we simulate
| Feature | Real (Bilt MCP or Checkout) | Simulated |
|---|---|---|
| Onboarding | nothing | document check with sample documents |
| Home, rent, credit | leases, rent payment history, rent credit balance, credit score (read only) | rent reporting setup |
| Secured card | card account summary, card application status, freeze/unfreeze | deposit, limit engine, upgrade path |
| Deals | offers, restaurant search, live availability, booking and cancelling; prepaid deal sold through Bilt Checkout | sample partner businesses and points multipliers (the MCP can't add points) |
| Referral and ratings | referral summary (read only) | ratings, Rental Passport |

The "Real" column lists Bilt MCP tools that exist; whether Tarun's account returns data for each (credit score, leases) is checked in his lane.

## Bilt Member MCP tools seen after sign-in (Sat 5:40 PM)
- Account and points: get_loyalty_user, get_loyalty_activity, get_loyalty_credit, get_point_accelerator_status, get_status_matches, get_signup_bonus_balance, get_referral_summary, get_bilt_cash_info, get_user_credit_score.
- Rent and home: list_my_leases, get_all_units, get_payment_history_v3, get_rent_credit_balance, get_rent_payment_options, get_autopays, get_rpps_autopay, get_active_invoices, get_rent_day_links, get_rent_day_offers_info, get_mortgage_loans, get_mortgage_loan_info.
- Card: get_bilt_cards, get_bilt_card_account_summary, get_bilt_card_application, get_bilt_card_transactions, get_bilt_card_statement, get_bilt_card_spend_summary, get_bilt_card_scheduled_payments, get_bilt_card_delivery_tracking, get_bilt_card_dispute_initiation, get_authorized_users, get_balance_transfer_summary, get_cardholder_offers_info, freeze_bilt_card, unfreeze_bilt_card.
- Dining and offers: get_offers, omnisearch, get_restaurant_by_name, get_reservation_availability, make_reservation, get_latest_reservations, cancel_dining_reservation.
- Fitness: get_fitness_credit, get_classes_at_location, get_fitness_class_details, book_fitness_class, get_fitness_classes_bookings, get_past_fitness_bookings, cancel_fitness_classes_booking.
- Travel: travel_flights_search, travel_hotel_search, travel_hotel_room_rates, get_travel_bookings, get_user_trips, get_flight_status, and more.
- Not available: rent payments and autopay changes (Bilt app only), point transfers, any write for points, onboarding, card issuing or credit lines, partner businesses.
- Sign-in: OAuth with public client `hackathon-connector`, callback on localhost port 45454 only. So the live demo runs on Tarun's laptop with his Bilt account; nobody else needs a Bilt account. Access ends the Monday after the event.

## Credits
- Anthropic: $25 Claude API credit per participant, emailed by NYU EEG.
- Whop: $25 with a .edu email at edu.whop.com/students.
- String: $20 with a .edu email at portal.usestring.ai.
- Netlify: 3,000 credits with code `NETLIFYNYU2026` in team billing (first 200 builders).
