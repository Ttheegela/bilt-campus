// Company admin dashboard (/admin): accounts, money, funnel, concierge token spend, and sample spending by school.
// Only for admins (ADMIN_EMAILS). Phone numbers and emails are masked; no immigration status or documents.
import { encrypt } from "./crypto.ts";
import { q, tx } from "./db.ts";
import { maskEmail, maskPhone } from "./auth.ts";

const n = "::float8"; // sums come back as numbers, not strings

export async function adminOverview() {
  const [totals] = await q<Record<string, number>>(`SELECT
    (SELECT count(*) FROM students WHERE is_student)${n} AS students,
    (SELECT count(*) FROM students WHERE is_student AND created_at > now() - interval '7 days')${n} AS students_7d,
    (SELECT count(*) FROM accounts WHERE student_id IS NOT NULL)${n} AS logins,
    (SELECT count(*) FROM accounts WHERE student_id IS NOT NULL AND phone IS NOT NULL)${n} AS phone_logins,
    (SELECT count(*) FROM accounts WHERE student_id IS NOT NULL AND email IS NOT NULL)${n} AS email_logins,
    (SELECT coalesce(sum(amount_cents), 0) FROM orders WHERE status = 'paid')${n} AS paid_cents,
    (SELECT count(*) FROM orders WHERE status = 'paid')${n} AS paid_orders,
    (SELECT coalesce(sum(amount_cents), 0) FROM orders WHERE status = 'created')${n} AS pending_cents,
    (SELECT coalesce(sum(deposit_cents), 0) FROM secured_cards WHERE status = 'approved')${n} AS deposits_cents,
    (SELECT coalesce(sum(limit_cents), 0) FROM secured_cards WHERE status = 'approved')${n} AS limits_cents,
    (SELECT count(*) FROM concierge_usage)${n} AS questions,
    (SELECT coalesce(sum(input_tokens), 0) FROM concierge_usage)${n} AS input_tokens,
    (SELECT coalesce(sum(output_tokens), 0) FROM concierge_usage)${n} AS output_tokens,
    (SELECT coalesce(sum(cost_microusd), 0) FROM concierge_usage)${n} AS cost_microusd`);

  const [funnel] = await q<Record<string, number>>(`SELECT
    (SELECT count(*) FROM students WHERE is_student)${n} AS joined,
    (SELECT count(*) FROM students WHERE is_student AND status IS NOT NULL)${n} AS status_answered,
    (SELECT count(DISTINCT student_id) FROM identity_checks WHERE result = 'verified' AND student_id IS NOT NULL)${n} AS documents_verified,
    (SELECT count(DISTINCT student_id) FROM consents WHERE type = 'deposit_pledge' AND withdrawn_at IS NULL AND student_id IS NOT NULL)${n} AS pledged,
    (SELECT count(DISTINCT student_id) FROM secured_cards WHERE status = 'approved')${n} AS card_approved,
    (SELECT count(*) FROM accounts WHERE student_id IS NOT NULL)${n} AS saved_login,
    (SELECT count(DISTINCT student_id) FROM concierge_usage WHERE student_id IS NOT NULL)${n} AS used_concierge,
    (SELECT count(*) FROM invite_signups)${n} AS joined_by_invite,
    (SELECT count(*) FROM referrals)${n} AS housing_referrals,
    (SELECT count(*) FROM ratings)${n} AS ratings`);

  const declineReasons = await q<{ reason: string; count: number }>(
    `SELECT r AS reason, count(*)${n} AS count FROM secured_cards, jsonb_array_elements_text(reasons->'reasons') AS r
     WHERE status = 'declined' GROUP BY r ORDER BY 2 DESC LIMIT 5`,
  );

  const daily = await q<{ day: string; signups: number; questions: number; cost_microusd: number }>(
    `SELECT to_char(d, 'YYYY-MM-DD') AS day,
            (SELECT count(*) FROM students s WHERE s.is_student AND s.created_at::date = d::date)${n} AS signups,
            (SELECT count(*) FROM concierge_usage u WHERE u.at::date = d::date)${n} AS questions,
            (SELECT coalesce(sum(cost_microusd), 0) FROM concierge_usage u WHERE u.at::date = d::date)${n} AS cost_microusd
     FROM generate_series(current_date - 13, current_date, interval '1 day') AS d ORDER BY d`,
  );

  const bySchool = await q<Record<string, number | string>>(
    `SELECT coalesce(s.school_name, 'No school') AS school, count(*)${n} AS students,
            count(c.student_id)${n} AS cards_approved,
            coalesce(sum(o.paid_cents), 0)${n} AS paid_cents,
            coalesce(sum(u.questions), 0)${n} AS questions,
            coalesce(sum(u.cost), 0)${n} AS cost_microusd
     FROM students s
     LEFT JOIN (SELECT DISTINCT student_id FROM secured_cards WHERE status = 'approved') c ON c.student_id = s.id
     LEFT JOIN (SELECT student_id, sum(amount_cents) FILTER (WHERE status = 'paid') AS paid_cents FROM orders GROUP BY student_id) o ON o.student_id = s.id
     LEFT JOIN (SELECT student_id, count(*) AS questions, sum(cost_microusd) AS cost FROM concierge_usage GROUP BY student_id) u ON u.student_id = s.id
     WHERE s.is_student GROUP BY 1 ORDER BY 2 DESC`,
  );

  const rows = await q<{
    id: string; name: string; school: string | null; joined_at: string; phone: string | null; email: string | null; demo: boolean | null;
    last_sign_in_at: string | null; card_status: string | null; limit_cents: number | null; deposit_cents: number | null;
    paid_cents: number; paid_orders: number; questions: number; tokens: number; cost_microusd: number;
  }>(
    `SELECT s.id, s.display_name AS name, s.school_name AS school, s.created_at AS joined_at, a.phone, a.email, a.is_demo AS demo,
            a.last_sign_in_at, c.status AS card_status, c.limit_cents, c.deposit_cents,
            coalesce(o.paid_cents, 0)${n} AS paid_cents, coalesce(o.paid_orders, 0)${n} AS paid_orders,
            coalesce(u.questions, 0)${n} AS questions, coalesce(u.tokens, 0)${n} AS tokens, coalesce(u.cost, 0)${n} AS cost_microusd
     FROM students s
     LEFT JOIN accounts a ON a.student_id = s.id
     LEFT JOIN LATERAL (SELECT status, limit_cents, deposit_cents FROM secured_cards WHERE student_id = s.id ORDER BY created_at DESC LIMIT 1) c ON true
     LEFT JOIN (SELECT student_id, sum(amount_cents) FILTER (WHERE status = 'paid') AS paid_cents, count(*) FILTER (WHERE status = 'paid') AS paid_orders
                FROM orders GROUP BY student_id) o ON o.student_id = s.id
     LEFT JOIN (SELECT student_id, count(*) AS questions, sum(input_tokens + output_tokens) AS tokens, sum(cost_microusd) AS cost
                FROM concierge_usage GROUP BY student_id) u ON u.student_id = s.id
     WHERE s.is_student ORDER BY s.created_at DESC LIMIT 200`,
  );
  const accounts = rows.map(({ phone, email, ...r }) => ({
    ...r,
    login: phone ? `Phone ${maskPhone(phone)}` : email ? `Email ${maskEmail(email)}` : "No login yet",
    demo: !!r.demo,
  }));

  // SAMPLE data (migration 0007): spending by school and category over the last three months.
  const schoolSpend = await q<{ school: string; category: string; spend_cents: number; transactions: number; per_student_cents: number }>(
    `SELECT school, category, sum(spend_cents)${n} AS spend_cents, sum(transactions)${n} AS transactions,
            (sum(spend_cents) / sum(students))${n} AS per_student_cents
     FROM sample_school_spend GROUP BY school, category ORDER BY school, spend_cents DESC`,
  );

  return { totals, funnel, declineReasons, daily, bySchool, accounts, schoolSpend };
}

// ---------- demo data ----------
// Dummy students with phone logins on fictional 555-01xx numbers, so the dashboard and sign-in can be shown to Bilt.
// Running it again replaces the previous demo students.
const DEMO = [
  { name: "Maya", school: "New York University", campus: "nyu", lat: 40.7295, lon: -73.9965, status: "student_visa", under21: false, deposit: 50000, orders: 3, questions: 9 },
  { name: "Arjun", school: "New York University", campus: "nyu", lat: 40.7295, lon: -73.9965, status: "student_visa", under21: false, deposit: 100000, orders: 2, questions: 6 },
  { name: "Sofia", school: "New York University", campus: "nyu", lat: 40.7295, lon: -73.9965, status: "us_citizen", under21: true, deposit: 0, orders: 1, questions: 3 },
  { name: "Daniel", school: "Columbia University", campus: null, lat: 40.8075, lon: -73.9626, status: "permanent_resident", under21: false, deposit: 30000, orders: 0, questions: 4 },
  { name: "Priya", school: "Columbia University", campus: null, lat: 40.8075, lon: -73.9626, status: "student_visa", under21: false, deposit: 50000, orders: 1, questions: 7 },
  { name: "Kenji", school: "Rutgers University–New Brunswick", campus: "rutgers-nb", lat: 40.5008, lon: -74.4474, status: "student_visa", under21: false, deposit: 30000, orders: 2, questions: 5 },
  { name: "Amara", school: "Rutgers University–New Brunswick", campus: "rutgers-nb", lat: 40.5008, lon: -74.4474, status: "us_citizen", under21: true, deposit: 0, orders: 0, questions: 2 },
  { name: "Lucas", school: "UCLA", campus: null, lat: 34.0689, lon: -118.4452, status: "us_citizen", under21: false, deposit: 50000, orders: 0, questions: 4 },
  { name: "Hana", school: "UCLA", campus: null, lat: 34.0689, lon: -118.4452, status: "student_visa", under21: false, deposit: 75000, orders: 0, questions: 8 },
  { name: "Omar", school: "Boston University", campus: null, lat: 42.3505, lon: -71.1054, status: "student_visa", under21: false, deposit: 50000, orders: 1, questions: 3 },
] as const;

export const DEMO_PHONE = (i: number) => `+1212555${String(101 + i).padStart(4, "0")}`; // +12125550101 ...

export async function loadDemoData(consentVersion: string) {
  return tx(async (tq) => {
    // Remove the previous demo students and everything linked to them, including rows a real student's deletion keeps.
    const demoIds = "SELECT student_id FROM accounts WHERE is_demo AND student_id IS NOT NULL";
    for (const table of ["identity_checks", "consents", "secured_cards", "orders", "concierge_usage"]) {
      await tq(`DELETE FROM ${table} WHERE student_id IN (${demoIds})`);
    }
    await tq(`DELETE FROM students WHERE id IN (${demoIds})`);
    for (const [i, d] of DEMO.entries()) {
      const joined = `now() - interval '${12 - i} days' - interval '${(i * 7) % 24} hours'`;
      const [s] = await tq(
        `INSERT INTO students (display_name, campus, school_name, school_lat, school_lon, is_student, status, is_under_21, bilt_member, created_at)
         VALUES ($1, $2, $3, $4, $5, true, $6, $7, true, ${joined}) RETURNING id`,
        [d.name, d.campus, d.school, d.lat, d.lon, d.status, d.under21],
      );
      const id = (s as { id: string }).id;
      await tq("INSERT INTO accounts (student_id, phone, is_demo, created_at, last_sign_in_at) VALUES ($1, $2, true, now(), now() - interval '1 hour' * $3)", [id, DEMO_PHONE(i), i + 1]);
      await tq("INSERT INTO consents (student_id, type, version) VALUES ($1, 'privacy_notice', $2)", [id, consentVersion]);
      await tq(
        `INSERT INTO identity_checks (student_id, doc_type, document_number_enc, expires_on, method, result, retain_until)
         VALUES ($1, $2, $3, current_date + 900, 'sample_document_demo', 'verified', current_date + interval '5 years')`,
        [id, d.status === "student_visa" ? "passport" : "us_drivers_license", encrypt(`DEMO${1000 + i}`)],
      );
      if (d.deposit > 0) {
        await tq("INSERT INTO consents (student_id, type, version) VALUES ($1, 'deposit_pledge', $2)", [id, consentVersion]);
        await tq(
          "INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons) VALUES ($1, $2, $2, 'approved', $3::jsonb)",
          [id, d.deposit, JSON.stringify({ reasons: [`$${d.deposit / 100} limit = your $${d.deposit / 100} deposit.`], nextStep: "Pay on time for 6 months to move toward an unsecured card." })],
        );
      } else {
        await tq("INSERT INTO secured_cards (student_id, deposit_cents, limit_cents, status, reasons) VALUES ($1, 0, 0, 'declined', $2::jsonb)", [
          id,
          JSON.stringify({ reasons: ["Under 21 without independent income or a cosigner aged 21 or older (Reg Z 1026.51(b))."], nextStep: "Add income or a cosigner." }),
        ]);
      }
      for (let k = 0; k < d.orders; k++) {
        await tq(
          `INSERT INTO orders (student_id, deal_id, amount_cents, checkout_reference, status, created_at) VALUES ($1, 'maple-steam-coffee-pass', 2000, $2, 'paid', now() - interval '1 day' * $3)`,
          [id, `demo-${i}-${k}`, k + 1],
        );
      }
      for (let k = 0; k < d.questions; k++) {
        const input = 6000 + ((i * 977 + k * 1543) % 7000);
        const output = 250 + ((i * 131 + k * 211) % 700);
        await tq(
          `INSERT INTO concierge_usage (student_id, school_name, model, input_tokens, output_tokens, cost_microusd, tool_calls, at)
           VALUES ($1, $2, 'claude-sonnet-5-5', $3, $4, $5, $6, now() - interval '1 hour' * $7)`,
          [id, d.school, input, output, input * 2 + output * 10, k % 3, (i * 13 + k * 5) % 300],
        );
      }
    }
    return { students: DEMO.length, phones: DEMO.map((_, i) => DEMO_PHONE(i)) };
  });
}
