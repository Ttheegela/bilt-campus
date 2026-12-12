-- 0002: retention, disputes and property-manager facts. Applies on top of 0001; never edit 0001.
--
-- Retention rules used below (read on consumerfinance.gov, Dec 12 2026):
-- * Reg B 12 CFR 1002.12(b)(1): keep a credit application, the notice of action taken and the statement of
--   specific reasons for 25 months after the applicant is notified. A card decision row is that record.
-- * Reg Z 12 CFR 1026.25(a): keep evidence of compliance for 2 years after the action. We keep a closed card
--   account and the deposit pledge behind it (the consumer's affirmative agreement to the security interest,
--   1026.12(d)(2)) for at least 2 years after the account closes.
-- * 31 CFR 1020.220(a)(3)(ii): identifying information 5 years after the account closes (0001 already does this).
-- * Reg B 1002.12(b)(4): records under investigation or enforcement are kept until final disposition, so every
--   retained table gets a legal_hold flag that the purge respects.
-- A retained row is detached from the student (student_id NULL) when they delete their data, and purged once
-- retain_until has passed.

-- 1. Records the law keeps survive "delete my data" -----------------------------------------------------------

ALTER TABLE consents DROP CONSTRAINT consents_student_id_fkey;
ALTER TABLE consents ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE consents
  ADD CONSTRAINT consents_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL;
ALTER TABLE consents ADD COLUMN retain_until date;
UPDATE consents SET retain_until = (accepted_at + interval '2 years')::date;
ALTER TABLE consents ALTER COLUMN retain_until SET DEFAULT (current_date + interval '2 years')::date;
ALTER TABLE consents ALTER COLUMN retain_until SET NOT NULL;
ALTER TABLE consents ADD COLUMN legal_hold boolean NOT NULL DEFAULT false;

ALTER TABLE secured_cards DROP CONSTRAINT secured_cards_student_id_fkey;
ALTER TABLE secured_cards ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE secured_cards
  ADD CONSTRAINT secured_cards_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL;
ALTER TABLE secured_cards ADD COLUMN retain_until date;
UPDATE secured_cards SET retain_until = (created_at + interval '25 months')::date;
ALTER TABLE secured_cards ALTER COLUMN retain_until SET DEFAULT (current_date + interval '25 months')::date;
ALTER TABLE secured_cards ALTER COLUMN retain_until SET NOT NULL;
ALTER TABLE secured_cards ADD COLUMN legal_hold boolean NOT NULL DEFAULT false;

ALTER TABLE identity_checks ADD COLUMN legal_hold boolean NOT NULL DEFAULT false;

-- 2. Disputes have an outcome (FCRA 15 USC 1681s-2) ----------------------------------------------------------
-- No dispute: all three empty. Open: disputed_at set, status 'open'. Resolved: 'corrected' or 'confirmed' with
-- resolved_at on or after disputed_at. Every branch tests for NULL explicitly: a CHECK that evaluates to NULL passes.

ALTER TABLE rental_passport_items ADD COLUMN dispute_status text
  CHECK (dispute_status IN ('open', 'corrected', 'confirmed'));
ALTER TABLE rental_passport_items ADD COLUMN resolved_at timestamptz;
UPDATE rental_passport_items SET dispute_status = 'open' WHERE disputed_at IS NOT NULL;
ALTER TABLE rental_passport_items ADD CONSTRAINT rental_passport_items_dispute_state CHECK (
     (disputed_at IS NULL AND dispute_status IS NULL AND resolved_at IS NULL)
  OR (disputed_at IS NOT NULL AND dispute_status IS NOT NULL AND dispute_status = 'open' AND resolved_at IS NULL)
  OR (disputed_at IS NOT NULL AND dispute_status IS NOT NULL AND dispute_status IN ('corrected', 'confirmed')
      AND resolved_at IS NOT NULL AND resolved_at >= disputed_at)
);

-- Opening a dispute (setting disputed_at) records status 'open' automatically, so the app's dispute route only
-- needs to set disputed_at and the note. Disputing a resolved item again reopens it.
CREATE FUNCTION rental_passport_items_open_dispute() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.disputed_at IS DISTINCT FROM OLD.disputed_at AND NEW.disputed_at IS NOT NULL
     AND NEW.dispute_status IS NOT DISTINCT FROM OLD.dispute_status THEN
    NEW.dispute_status := 'open';
    NEW.resolved_at := NULL;
  ELSIF NEW.disputed_at IS NOT NULL AND NEW.dispute_status IS NULL THEN
    NEW.dispute_status := 'open';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER rental_passport_items_open_dispute
  BEFORE INSERT OR UPDATE OF disputed_at, dispute_status ON rental_passport_items
  FOR EACH ROW EXECUTE FUNCTION rental_passport_items_open_dispute();

-- 3. Property-manager facts about a tenant are Passport items the student sees and can dispute ---------------
-- The student must know who reported a fact in order to dispute it.

ALTER TABLE rental_passport_items ADD COLUMN reported_by text CHECK (char_length(reported_by) <= 80);
ALTER TABLE rental_passport_items ADD CONSTRAINT rental_passport_items_manager_named
  CHECK (source <> 'property_manager' OR reported_by IS NOT NULL);

-- Ratings are tenant -> property manager only. Fails loudly, rather than deleting anything, if a
-- manager_to_tenant rating already exists.
ALTER TABLE ratings DROP CONSTRAINT ratings_direction_check;
ALTER TABLE ratings ADD CONSTRAINT ratings_direction_check CHECK (direction = 'tenant_to_manager');
ALTER TABLE ratings ALTER COLUMN direction SET DEFAULT 'tenant_to_manager';

-- 4. The full identity record lives with the bank or identity vendor --------------------------------------------
-- Bilt Campus keeps the result, the document description and this reference; never legal name, birth date or address.

ALTER TABLE identity_checks ADD COLUMN vendor_reference text CHECK (char_length(vendor_reference) <= 100);

-- 5. Indexes ------------------------------------------------------------------------------------------------------

CREATE INDEX ratings_student ON ratings (student_id);
CREATE INDEX referrals_student ON referrals (student_id);
CREATE INDEX orders_student ON orders (student_id);
CREATE INDEX passport_shares_student ON passport_shares (student_id);
-- The daily purge reads only detached rows.
CREATE INDEX identity_checks_detached ON identity_checks (retain_until) WHERE student_id IS NULL;
CREATE INDEX consents_detached ON consents (retain_until) WHERE student_id IS NULL;
CREATE INDEX secured_cards_detached ON secured_cards (retain_until) WHERE student_id IS NULL;

-- 6. Delete my data, in one statement --------------------------------------------------------------------------
-- Called by server/retention.ts. A function call is atomic: everything below happens, or nothing does.
-- Returns NULL when the student doesn't exist. The audit entry carries counts only, never personal data.

CREATE FUNCTION delete_student_data(p_student uuid, p_today date DEFAULT current_date)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_opened      boolean;
  v_card_until  date;
  v_card_rows   integer;
  v_pledges     integer := 0;
  v_cip_rows    integer := 0;
  v_shares      integer;
  v_items       integer;
  v_ratings     integer;
  v_referrals   integer;
  v_consents    integer;
  v_result      jsonb;
BEGIN
  PERFORM 1 FROM students WHERE id = p_student FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Was a card account ever opened? ('closed' rows were approved before.)
  SELECT EXISTS (SELECT 1 FROM secured_cards WHERE student_id = p_student AND status IN ('approved', 'closed'))
    INTO v_opened;

  -- Close any open card. Closed accounts are kept 2 years after closing (Reg Z 1026.25(a));
  -- every decision, approved or declined, at least 25 months after it was made (Reg B 1002.12(b)(1), the column default).
  UPDATE secured_cards SET status = 'closed', closed_at = now()
   WHERE student_id = p_student AND status = 'approved';
  UPDATE secured_cards
     SET retain_until = GREATEST(retain_until, (COALESCE(closed_at::date, p_today) + interval '2 years')::date)
   WHERE student_id = p_student AND status = 'closed';
  SELECT count(*), max(retain_until) INTO v_card_rows, v_card_until FROM secured_cards WHERE student_id = p_student;

  -- The deposit pledge lives as long as the card records it backs; every other consent is deleted.
  IF v_card_until IS NOT NULL THEN
    UPDATE consents
       SET withdrawn_at = COALESCE(withdrawn_at, now()), retain_until = GREATEST(retain_until, v_card_until)
     WHERE student_id = p_student AND type = 'deposit_pledge';
    GET DIAGNOSTICS v_pledges = ROW_COUNT;
  END IF;
  DELETE FROM consents
   WHERE student_id = p_student AND NOT (type = 'deposit_pledge' AND v_card_until IS NOT NULL);
  GET DIAGNOSTICS v_consents = ROW_COUNT;

  -- CIP record: kept 5 years after the account closes if one was opened, otherwise deleted now.
  IF v_opened THEN
    UPDATE identity_checks SET retain_until = GREATEST(retain_until, (p_today + interval '5 years')::date)
     WHERE student_id = p_student;
    GET DIAGNOSTICS v_cip_rows = ROW_COUNT;
  ELSE
    DELETE FROM identity_checks WHERE student_id = p_student;
  END IF;

  DELETE FROM passport_shares WHERE student_id = p_student;
  GET DIAGNOSTICS v_shares = ROW_COUNT;
  DELETE FROM rental_passport_items WHERE student_id = p_student;
  GET DIAGNOSTICS v_items = ROW_COUNT;
  DELETE FROM ratings WHERE student_id = p_student;
  GET DIAGNOSTICS v_ratings = ROW_COUNT;
  DELETE FROM referrals WHERE student_id = p_student;
  GET DIAGNOSTICS v_referrals = ROW_COUNT;

  -- Removing the student detaches what is kept (ON DELETE SET NULL): CIP record, card decisions, pledge, orders.
  DELETE FROM students WHERE id = p_student;

  v_result := jsonb_build_object(
    'deleted', true,
    'keptCipRecord', v_opened,
    'kept', jsonb_build_object('identityChecks', v_cip_rows, 'cardDecisions', v_card_rows, 'depositPledges', v_pledges),
    'removed', jsonb_build_object('consents', v_consents, 'passportItems', v_items, 'passportShares', v_shares,
                                  'ratings', v_ratings, 'referrals', v_referrals)
  );
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (NULL, 'student', 'data.delete', v_result);
  RETURN v_result;
END
$$;

-- 7. Daily purge of detached records past retain_until -----------------------------------------------------------
-- Only rows already detached from a student, past their date and not on legal hold.

CREATE FUNCTION purge_expired(p_today date DEFAULT current_date)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_identity integer;
  v_consents integer;
  v_cards    integer;
  v_result   jsonb;
BEGIN
  DELETE FROM identity_checks WHERE student_id IS NULL AND retain_until < p_today AND NOT legal_hold;
  GET DIAGNOSTICS v_identity = ROW_COUNT;
  DELETE FROM consents WHERE student_id IS NULL AND retain_until < p_today AND NOT legal_hold;
  GET DIAGNOSTICS v_consents = ROW_COUNT;
  DELETE FROM secured_cards WHERE student_id IS NULL AND retain_until < p_today AND NOT legal_hold;
  GET DIAGNOSTICS v_cards = ROW_COUNT;

  v_result := jsonb_build_object('identityChecks', v_identity, 'consents', v_consents, 'cardDecisions', v_cards,
                                 'asOf', p_today);
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (NULL, 'system', 'retention.purge', v_result);
  RETURN v_result;
END
$$;
