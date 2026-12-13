-- 0003: student-to-student invite links ("Invite classmates").
--
-- A student gets one active link, /join?ref=BC-XXXXXXXX, and shares it with any number of classmates. A classmate
-- who signs up through it is recorded once. The code is random, with no name in it, because links get pasted into
-- group chats. The inviter sees how many joined, never who.
--
-- Rewards: Bilt pays member-get-member rewards, never a property manager (docs/compliance-framework.md, section 5).
-- This schema records who joined through whose link and awards nothing itself.

CREATE TABLE invite_links (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  code        text NOT NULL UNIQUE CHECK (code ~ '^BC-[0-9A-F]{8}$'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at  timestamptz
);
-- One active link per student. Revoking a leaked link and asking again makes a new one.
CREATE UNIQUE INDEX invite_links_one_active ON invite_links (student_id) WHERE revoked_at IS NULL;

CREATE TABLE invite_signups (
  student_id  uuid PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,  -- joins through at most one link
  invite_id   uuid NOT NULL REFERENCES invite_links(id) ON DELETE CASCADE,
  joined_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invite_signups_invite ON invite_signups (invite_id);

-- Nobody can join through their own link, however the row is written.
CREATE FUNCTION invite_signups_not_self() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM invite_links WHERE id = NEW.invite_id AND student_id = NEW.student_id) THEN
    RAISE EXCEPTION 'A student cannot join through their own invite link' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER invite_signups_not_self BEFORE INSERT OR UPDATE ON invite_signups
  FOR EACH ROW EXECUTE FUNCTION invite_signups_not_self();

-- The student's active code, created on first ask. NULL if there is no such student.
CREATE FUNCTION invite_link_for(p_student uuid) RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_code text;
BEGIN
  PERFORM 1 FROM students WHERE id = p_student;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  FOR attempt IN 1..5 LOOP
    SELECT code INTO v_code FROM invite_links WHERE student_id = p_student AND revoked_at IS NULL;
    IF FOUND THEN
      RETURN v_code;
    END IF;
    BEGIN
      INSERT INTO invite_links (student_id, code)
      VALUES (p_student, 'BC-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)))
      RETURNING code INTO v_code;
      INSERT INTO audit_log (student_id, actor, action, detail) VALUES (p_student, 'student', 'invite.create', '{}');
      RETURN v_code;
    EXCEPTION WHEN unique_violation THEN
      -- A parallel call made the active link, or the random code was taken: look again.
    END;
  END LOOP;
  RAISE EXCEPTION 'Could not create an invite link';
END
$$;

-- Records that p_student signed up through p_code. Returns one of:
-- joined, unknown_code, revoked, own_code, already_joined, too_late (signed up more than a day ago), unknown_student.
CREATE FUNCTION redeem_invite(p_student uuid, p_code text, p_window interval DEFAULT interval '1 day') RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_invite  invite_links%ROWTYPE;
  v_created timestamptz;
BEGIN
  SELECT created_at INTO v_created FROM students WHERE id = p_student;
  IF NOT FOUND THEN
    RETURN 'unknown_student';
  END IF;
  SELECT * INTO v_invite FROM invite_links WHERE code = upper(btrim(COALESCE(p_code, '')));
  IF NOT FOUND THEN
    RETURN 'unknown_code';
  END IF;
  IF v_invite.revoked_at IS NOT NULL THEN
    RETURN 'revoked';
  END IF;
  IF v_invite.student_id = p_student THEN
    RETURN 'own_code';
  END IF;
  IF EXISTS (SELECT 1 FROM invite_signups WHERE student_id = p_student) THEN
    RETURN 'already_joined';
  END IF;
  IF v_created < now() - p_window THEN
    RETURN 'too_late';
  END IF;
  INSERT INTO invite_signups (student_id, invite_id) VALUES (p_student, v_invite.id) ON CONFLICT (student_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN 'already_joined';
  END IF;
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (p_student, 'student', 'invite.join', '{}');
  RETURN 'joined';
END
$$;

-- delete_student_data from 0002, now also removing invite links and signups and counting them.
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
