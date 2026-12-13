-- 0004: two referral systems.
--
-- 1. Invite friends (0003's invite links): anyone can join through a link, students or not. A non-student has no
--    campus; is_student makes that explicit, and a student must have a campus.
-- 2. Housing referral (the referrals table): a Bilt member moving out refers another existing Bilt member to rent
--    their place. Both sides must be Bilt members, so the reward stays a Bilt member-get-member reward paid by Bilt,
--    never by the property manager (NY RPL 442; docs/compliance-framework.md, section 5). One code, one person.
--
-- Bilt membership is students.bilt_member. In the demo the student says they have a Bilt account; in production,
-- signing in with Bilt would set it.

-- Non-students
ALTER TABLE students ADD COLUMN is_student boolean NOT NULL DEFAULT true;
UPDATE students SET is_student = (campus IS NOT NULL);
ALTER TABLE students ADD CONSTRAINT students_campus_if_student CHECK (is_student = (campus IS NOT NULL));

-- Housing referral: who accepted it, and when
ALTER TABLE referrals ADD COLUMN referred_student_id uuid REFERENCES students(id) ON DELETE SET NULL;
ALTER TABLE referrals ADD COLUMN accepted_at timestamptz;
ALTER TABLE referrals ADD CONSTRAINT referrals_not_self CHECK (referred_student_id IS NULL OR referred_student_id <> student_id);
CREATE INDEX referrals_referred ON referrals (referred_student_id);

-- Accepts a housing referral for p_student. Returns one of:
-- accepted, already_yours (they accepted it before), unknown_code, own_code, not_bilt_member, taken (someone else
-- accepted it), unknown_student.
CREATE FUNCTION accept_housing_referral(p_student uuid, p_code text) RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_member boolean;
  v_ref    referrals%ROWTYPE;
BEGIN
  SELECT bilt_member INTO v_member FROM students WHERE id = p_student;
  IF NOT FOUND THEN
    RETURN 'unknown_student';
  END IF;
  SELECT * INTO v_ref FROM referrals WHERE code = upper(btrim(COALESCE(p_code, ''))) FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'unknown_code';
  END IF;
  IF v_ref.student_id = p_student THEN
    RETURN 'own_code';
  END IF;
  IF v_ref.referred_student_id = p_student THEN
    RETURN 'already_yours';
  END IF;
  IF v_ref.referred_student_id IS NOT NULL OR v_ref.accepted_at IS NOT NULL THEN
    RETURN 'taken';
  END IF;
  IF NOT v_member THEN
    RETURN 'not_bilt_member';
  END IF;
  UPDATE referrals SET referred_student_id = p_student, accepted_at = now(), status = 'joined' WHERE id = v_ref.id;
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (p_student, 'student', 'referral.accept', '{}');
  RETURN 'accepted';
END
$$;
