-- 0007: real sign-in (F13 in issue #19) and the company admin dashboard.
-- * A student signs in the way Bilt signs members in, with a phone number and a one-time code, or with email and a
--   password. A login belongs to at most one student; deleting the student (delete my data) deletes the login.
--   Staff (the admin dashboard) have a login with no student. Admins are the emails in the ADMIN_EMAILS setting.
-- * concierge_usage: one row per concierge answer with its tokens and estimated cost. No question or answer text.
-- * sample_school_spend: SAMPLE spending by school and category, shown on the dashboard as sample data. It stands in
--   for what Bilt would see from card transactions; no real student's spending is in it.

CREATE TABLE accounts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id       uuid UNIQUE REFERENCES students(id) ON DELETE CASCADE,  -- NULL for staff
  phone            text UNIQUE CHECK (phone ~ '^\+1[2-9][0-9]{9}$'),     -- E.164, U.S. numbers
  email            text UNIQUE CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254 AND email LIKE '%_@_%'),
  password_hash    text CHECK (password_hash LIKE 'scrypt$%'),            -- scrypt$N$r$p$salt$hash, never the password
  is_demo          boolean NOT NULL DEFAULT false,                        -- loaded by "Load demo data" on the dashboard
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at  timestamptz,
  CHECK (phone IS NOT NULL OR email IS NOT NULL),
  CHECK ((email IS NULL) = (password_hash IS NULL)),
  CHECK (student_id IS NOT NULL OR email IS NOT NULL)                   -- staff sign in with email
);

-- One pending code per phone. Only a hash is stored; it expires after 10 minutes or 5 wrong tries.
CREATE TABLE otp_codes (
  phone       text PRIMARY KEY,
  code_hash   text NOT NULL,
  expires_at  timestamptz NOT NULL,
  attempts    integer NOT NULL DEFAULT 0
);

CREATE TABLE concierge_usage (
  id             bigserial PRIMARY KEY,
  student_id     uuid REFERENCES students(id) ON DELETE SET NULL,
  school_name    text,
  model          text NOT NULL,
  input_tokens   integer NOT NULL CHECK (input_tokens >= 0),
  output_tokens  integer NOT NULL CHECK (output_tokens >= 0),
  cost_microusd  integer NOT NULL CHECK (cost_microusd >= 0),   -- estimate at list price
  tool_calls     integer NOT NULL DEFAULT 0,
  at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX concierge_usage_student ON concierge_usage (student_id);
CREATE INDEX concierge_usage_at ON concierge_usage (at);

CREATE TABLE sample_school_spend (
  school        text NOT NULL,
  category      text NOT NULL,
  month         date NOT NULL,
  students      integer NOT NULL CHECK (students > 0),
  spend_cents   bigint NOT NULL CHECK (spend_cents >= 0),
  transactions  integer NOT NULL CHECK (transactions >= 0),
  PRIMARY KEY (school, category, month)
);

-- Monthly spend per active student, in dollars, and the average ticket, per school and category. The patterns are
-- illustrative: NYU leans to fitness classes, experiences and comedy; Columbia to dining and books; Rutgers-New
-- Brunswick to groceries and transit; UCLA to rideshare and fitness; BU to travel.
INSERT INTO sample_school_spend (school, category, month, students, spend_cents, transactions)
SELECT w.school, w.category, m.month,
       round(s.students * m.growth)::integer,
       round(s.students * m.growth * w.per_student * 100 * CASE WHEN w.category = 'Travel' AND m.month = DATE '2026-12-01' THEN 1.8 ELSE 1 END)::bigint,
       round(s.students * m.growth * w.per_student / w.ticket * CASE WHEN w.category = 'Travel' AND m.month = DATE '2026-12-01' THEN 1.8 ELSE 1 END)::integer
FROM (VALUES
  ('New York University', 'Fitness classes', 38, 28), ('New York University', 'Experiences and events', 30, 35),
  ('New York University', 'Comedy and live shows', 22, 25), ('New York University', 'Dining', 120, 22),
  ('New York University', 'Coffee', 34, 6), ('New York University', 'Groceries', 70, 31),
  ('New York University', 'Transit and rideshare', 45, 14), ('New York University', 'Travel', 40, 180),
  ('New York University', 'Books and supplies', 12, 40),
  ('Columbia University', 'Fitness classes', 18, 26), ('Columbia University', 'Experiences and events', 15, 32),
  ('Columbia University', 'Comedy and live shows', 8, 24), ('Columbia University', 'Dining', 105, 24),
  ('Columbia University', 'Coffee', 40, 6), ('Columbia University', 'Groceries', 85, 34),
  ('Columbia University', 'Transit and rideshare', 35, 13), ('Columbia University', 'Travel', 30, 170),
  ('Columbia University', 'Books and supplies', 28, 45),
  ('Rutgers University–New Brunswick', 'Fitness classes', 10, 22), ('Rutgers University–New Brunswick', 'Experiences and events', 8, 28),
  ('Rutgers University–New Brunswick', 'Comedy and live shows', 4, 22), ('Rutgers University–New Brunswick', 'Dining', 75, 16),
  ('Rutgers University–New Brunswick', 'Coffee', 18, 5), ('Rutgers University–New Brunswick', 'Groceries', 95, 38),
  ('Rutgers University–New Brunswick', 'Transit and rideshare', 60, 11), ('Rutgers University–New Brunswick', 'Travel', 20, 150),
  ('Rutgers University–New Brunswick', 'Books and supplies', 22, 42),
  ('UCLA', 'Fitness classes', 34, 27), ('UCLA', 'Experiences and events', 26, 38),
  ('UCLA', 'Comedy and live shows', 6, 26), ('UCLA', 'Dining', 92, 20),
  ('UCLA', 'Coffee', 28, 6), ('UCLA', 'Groceries', 78, 33),
  ('UCLA', 'Transit and rideshare', 55, 18), ('UCLA', 'Travel', 50, 190),
  ('UCLA', 'Books and supplies', 20, 41),
  ('Boston University', 'Fitness classes', 30, 25), ('Boston University', 'Experiences and events', 18, 30),
  ('Boston University', 'Comedy and live shows', 10, 23), ('Boston University', 'Dining', 98, 21),
  ('Boston University', 'Coffee', 36, 6), ('Boston University', 'Groceries', 72, 32),
  ('Boston University', 'Transit and rideshare', 30, 12), ('Boston University', 'Travel', 45, 175),
  ('Boston University', 'Books and supplies', 18, 39)
) AS w(school, category, per_student, ticket)
JOIN (VALUES
  ('New York University', 2100), ('Columbia University', 1250), ('Rutgers University–New Brunswick', 1650),
  ('UCLA', 1400), ('Boston University', 900)
) AS s(school, students) ON s.school = w.school
CROSS JOIN (VALUES (DATE '2026-10-01', 0.86), (DATE '2026-11-01', 0.94), (DATE '2026-12-01', 1.0)) AS m(month, growth);
