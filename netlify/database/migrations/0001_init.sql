-- Bilt Campus schema. Design rules (docs/architecture.md):
-- * Never store nationality or country of origin on the student. The passport's issuing country exists only
--   inside the CIP record (identity_checks), encrypted, because 31 CFR 1020.220(a)(2) requires it.
-- * Never store document images. identity_checks keeps the document description CIP asks for.
-- * Ratings and Rental Passport items are objective facts only, never free-form scores.
-- * Fields ending in _enc hold AES-256-GCM ciphertext made by the app (server/crypto.ts); the key is in env.

CREATE TYPE immigration_status AS ENUM ('us_citizen', 'permanent_resident', 'student_visa', 'other');

CREATE TABLE students (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name      text CHECK (char_length(display_name) <= 40),   -- first name the student types; shown in the app
  campus            text CHECK (campus IN ('nyu', 'rutgers-nb')),
  status            immigration_status,                              -- "citizenship or immigration status" (Reg B 1002.5(e))
  is_under_21       boolean,                                         -- drives the Reg Z 1026.51(b) ability-to-pay path
  status_recheck_on date,                                            -- program end date read from the I-20
  bilt_member       boolean NOT NULL DEFAULT false,                  -- signed in with "Continue with Bilt"
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- CIP record: description of the document relied on (31 CFR 1020.220(a)(3)(i)(B)).
-- Kept 5 years after the record is made; identifying info 5 years after the account closes.
-- student_id is set to NULL (not deleted) when a student deletes their data, so the legally required record survives.
CREATE TABLE identity_checks (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id           uuid REFERENCES students(id) ON DELETE SET NULL,
  doc_type             text NOT NULL CHECK (doc_type IN ('passport', 'i20', 'us_drivers_license', 'us_passport', 'green_card')),
  issuing_country_enc  text,                                         -- encrypted; never read by decision code
  document_number_enc  text NOT NULL,                                -- encrypted passport / SEVIS / license number
  expires_on           date,
  method               text NOT NULL CHECK (method IN ('sample_document_demo', 'documentary', 'non_documentary')),
  result               text NOT NULL CHECK (result IN ('verified', 'failed', 'needs_review')),
  verified_at          timestamptz NOT NULL DEFAULT now(),
  retain_until         date NOT NULL                                 -- verified_at + 5 years; extended on account close
);
CREATE INDEX identity_checks_student ON identity_checks (student_id);

CREATE TABLE consents (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  type         text NOT NULL CHECK (type IN ('privacy_notice', 'rent_reporting', 'deposit_pledge')),
  version      text NOT NULL,
  accepted_at  timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  UNIQUE (student_id, type, version)
);

CREATE TABLE secured_cards (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  product       text NOT NULL DEFAULT 'bilt_blue' CHECK (product IN ('bilt_blue', 'bilt_obsidian', 'bilt_palladium')),
  deposit_cents integer NOT NULL CHECK (deposit_cents >= 0),
  limit_cents   integer NOT NULL CHECK (limit_cents >= 0),
  status        text NOT NULL CHECK (status IN ('approved', 'declined', 'closed')),
  reasons       jsonb NOT NULL,                                     -- Reg B 1002.9: specific reasons, written by code
  created_at    timestamptz NOT NULL DEFAULT now(),
  closed_at     timestamptz
);
CREATE INDEX secured_cards_student ON secured_cards (student_id);

-- Rental Passport: objective items only. The student sees, shares and disputes each one.
CREATE TABLE rental_passport_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('on_time_rent', 'lease_completed', 'move_out_inspection')),
  source       text NOT NULL CHECK (source IN ('bilt_rent_history', 'property_manager', 'sample')),
  period       text NOT NULL,                                        -- e.g. '2026-11' or a lease term
  passed       boolean NOT NULL,
  disputed_at  timestamptz,
  dispute_note text CHECK (char_length(dispute_note) <= 500),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, kind, period)
);

-- Shared per application; the student can revoke a share.
CREATE TABLE passport_shares (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  token       text NOT NULL UNIQUE,
  recipient   text NOT NULL CHECK (char_length(recipient) <= 80),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz
);

-- Two-way ratings. Tenant -> property manager on repairs and deposit return; property manager -> tenant on
-- objective items. Answers are yes/no or day counts, never free text.
CREATE TABLE ratings (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  direction         text NOT NULL CHECK (direction IN ('tenant_to_manager', 'manager_to_tenant')),
  property_manager  text NOT NULL CHECK (char_length(property_manager) <= 80),
  answers           jsonb NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Member-get-member referral, paid in Bilt points by Bilt (never by the property manager: NY RPL 442).
CREATE TABLE referrals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  code        text NOT NULL UNIQUE,
  property    text NOT NULL CHECK (char_length(property) <= 80),
  status      text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'joined', 'rewarded')),
  points      integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Prepaid deals sold through Bilt Checkout. We never see a card number.
CREATE TABLE orders (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id          uuid REFERENCES students(id) ON DELETE SET NULL,
  deal_id             text NOT NULL,
  amount_cents        integer NOT NULL CHECK (amount_cents > 0),
  checkout_reference  text,
  status              text NOT NULL CHECK (status IN ('created', 'paid', 'failed', 'cancelled')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Partner deal switches from the Whop Campus Partner webhook, layered over data/partners.json.
CREATE TABLE partner_deal_state (
  partner_id          text PRIMARY KEY,
  active              boolean NOT NULL,
  whop_membership_id  text,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Who did what, without personal data in `detail`.
CREATE TABLE audit_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  uuid,                                                  -- no FK: entries outlive a deleted student
  actor       text NOT NULL CHECK (actor IN ('student', 'system', 'bilt_mcp', 'whop', 'checkout')),
  action      text NOT NULL,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_student ON audit_log (student_id, at);
