-- 0005: fixes from the data review (issue #18), any school (issue #17), and the DS-2019 document type.
-- Safe on a database that already has data: duplicates are resolved before each unique index is created, and every
-- backfill runs before the constraint that needs it.

-- 1. One rating per student per property manager (#18 item 1) ----------------------------------------------------
-- The route already keeps one (update, then insert); this makes it race-proof. Keep the newest of any duplicates.
DELETE FROM ratings r
 USING ratings newer
 WHERE r.student_id = newer.student_id
   AND r.direction = newer.direction
   AND lower(r.property_manager) = lower(newer.property_manager)
   AND (r.created_at, r.id) < (newer.created_at, newer.id);
CREATE UNIQUE INDEX ratings_one_per_manager ON ratings (student_id, direction, lower(property_manager));

-- 2. One approved (open) card per student (#18 item 2) -----------------------------------------------------------
-- The route serializes applications per student (bc48b98); this is the database-level guarantee. Close all but the
-- newest approved card first.
UPDATE secured_cards c
   SET status = 'closed', closed_at = COALESCE(c.closed_at, now())
  FROM secured_cards newer
 WHERE c.student_id = newer.student_id
   AND c.status = 'approved' AND newer.status = 'approved'
   AND (c.created_at, c.id) < (newer.created_at, newer.id);
CREATE UNIQUE INDEX secured_cards_one_open ON secured_cards (student_id) WHERE status = 'approved';

-- 3. Rent months from the one demo Bilt account are labelled as such (#18 item 4) ---------------------------------
-- 'bilt_rent_history' is kept for a student linked to their own Bilt account (real sign-in, not built yet).
ALTER TABLE rental_passport_items DROP CONSTRAINT rental_passport_items_source_check;
ALTER TABLE rental_passport_items ADD CONSTRAINT rental_passport_items_source_check
  CHECK (source IN ('bilt_rent_history', 'demo_bilt_account', 'property_manager', 'sample'));
UPDATE rental_passport_items SET source = 'demo_bilt_account' WHERE source = 'bilt_rent_history';

-- 4. Any school (#17) ---------------------------------------------------------------------------------------------
-- A student stores the school they picked, with its coordinates. `campus` stays as the optional sample-partner area
-- ('nyu', 'rutgers-nb' or null): the fictional sample-partner deals exist only there.
ALTER TABLE students ADD COLUMN school_name text CHECK (char_length(school_name) BETWEEN 1 AND 120);
ALTER TABLE students ADD COLUMN school_lat double precision CHECK (school_lat BETWEEN -90 AND 90);
ALTER TABLE students ADD COLUMN school_lon double precision CHECK (school_lon BETWEEN -180 AND 180);
ALTER TABLE students ADD CONSTRAINT students_school_point CHECK ((school_lat IS NULL) = (school_lon IS NULL));

-- A row written with only a sample-partner campus (today's onboarding, the seed) gets that campus's school.
CREATE FUNCTION students_school_from_campus() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.school_name IS NULL AND NEW.campus = 'nyu' THEN
    NEW.school_name := 'New York University'; NEW.school_lat := 40.7295; NEW.school_lon := -73.9965;
  ELSIF NEW.school_name IS NULL AND NEW.campus = 'rutgers-nb' THEN
    NEW.school_name := 'Rutgers University–New Brunswick'; NEW.school_lat := 40.5008; NEW.school_lon := -74.4474;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER students_school_from_campus BEFORE INSERT OR UPDATE OF campus, school_name ON students
  FOR EACH ROW EXECUTE FUNCTION students_school_from_campus();

UPDATE students SET school_name = NULL WHERE campus IS NOT NULL;  -- fires the trigger to backfill existing students

-- "A student has a school" replaces "a student has one of two campuses" (0004).
ALTER TABLE students DROP CONSTRAINT students_campus_if_student;
ALTER TABLE students ADD CONSTRAINT students_school_if_student CHECK (is_student = (school_name IS NOT NULL));

-- 5. DS-2019 for J-1 students (F17 in #19) -------------------------------------------------------------------------
ALTER TABLE identity_checks DROP CONSTRAINT identity_checks_doc_type_check;
ALTER TABLE identity_checks ADD CONSTRAINT identity_checks_doc_type_check
  CHECK (doc_type IN ('passport', 'i20', 'ds2019', 'us_drivers_license', 'us_passport', 'green_card'));

-- 6. Delete my data detaches the student's audit trail (#18 item 3) ----------------------------------------------
-- Audit rows carry ids and outcomes only, but with the student's id they re-link the kept card decision and CIP record
-- to that student. Same function as 0003, plus one UPDATE before the student row goes.
CREATE OR REPLACE FUNCTION delete_student_data(p_student uuid, p_today date DEFAULT current_date)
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
  v_inv_links   integer;
  v_inv_signups integer;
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
  -- Invite links: their own link and its signups, and the record of whose link they joined through.
  DELETE FROM invite_signups
   WHERE student_id = p_student OR invite_id IN (SELECT id FROM invite_links WHERE student_id = p_student);
  GET DIAGNOSTICS v_inv_signups = ROW_COUNT;
  DELETE FROM invite_links WHERE student_id = p_student;
  GET DIAGNOSTICS v_inv_links = ROW_COUNT;

  -- The audit trail stays (it records what the bank did) but no longer points at the student. Purged after 25 months.
  UPDATE audit_log SET student_id = NULL WHERE student_id = p_student;

  -- Removing the student detaches what is kept (ON DELETE SET NULL): CIP record, card decisions, pledge, orders.
  DELETE FROM students WHERE id = p_student;

  v_result := jsonb_build_object(
    'deleted', true,
    'keptCipRecord', v_opened,
    'kept', jsonb_build_object('identityChecks', v_cip_rows, 'cardDecisions', v_card_rows, 'depositPledges', v_pledges),
    'removed', jsonb_build_object('consents', v_consents, 'passportItems', v_items, 'passportShares', v_shares,
                                  'ratings', v_ratings, 'referrals', v_referrals,
                                  'inviteLinks', v_inv_links, 'inviteSignups', v_inv_signups)
  );
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (NULL, 'student', 'data.delete', v_result);
  RETURN v_result;
END
$$;

-- Students deleted before this migration: detach what they left in the audit log.
UPDATE audit_log a SET student_id = NULL
 WHERE a.student_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM students s WHERE s.id = a.student_id);

-- 7. The daily purge also clears old detached audit rows and abandoned orders (#18 items 3 and 5) ----------------
-- Detached audit rows: 25 months, the same as the card decisions they describe (Reg B 1002.12(b)(1)).
-- Unpaid orders (created, failed, cancelled): 1 day; nothing was charged and a checkout session doesn't last longer.
-- Paid orders are kept (and detached on delete) as the record of a payment.
CREATE OR REPLACE FUNCTION purge_expired(p_today date DEFAULT current_date)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_identity integer;
  v_consents integer;
  v_cards    integer;
  v_audit    integer;
  v_orders   integer;
  v_result   jsonb;
BEGIN
  DELETE FROM identity_checks WHERE student_id IS NULL AND retain_until < p_today AND NOT legal_hold;
  GET DIAGNOSTICS v_identity = ROW_COUNT;
  DELETE FROM consents WHERE student_id IS NULL AND retain_until < p_today AND NOT legal_hold;
  GET DIAGNOSTICS v_consents = ROW_COUNT;
  DELETE FROM secured_cards WHERE student_id IS NULL AND retain_until < p_today AND NOT legal_hold;
  GET DIAGNOSTICS v_cards = ROW_COUNT;
  DELETE FROM audit_log WHERE student_id IS NULL AND at < (p_today - interval '25 months');
  GET DIAGNOSTICS v_audit = ROW_COUNT;
  DELETE FROM orders WHERE status <> 'paid' AND created_at < (p_today - interval '1 day');
  GET DIAGNOSTICS v_orders = ROW_COUNT;

  v_result := jsonb_build_object('identityChecks', v_identity, 'consents', v_consents, 'cardDecisions', v_cards,
                                 'auditEntries', v_audit, 'unpaidOrders', v_orders, 'asOf', p_today);
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (NULL, 'system', 'retention.purge', v_result);
  RETURN v_result;
END
$$;
