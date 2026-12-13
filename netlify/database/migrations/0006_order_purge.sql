-- 0006: the daily purge keeps an order that may have been paid (F18 in issue #19).
-- 0005 deleted every order not marked 'paid' after a day. An order only becomes 'paid' when the app reads the session
-- back from Bilt Checkout, so a student who paid and closed the tab before that left a 'created' order with a Checkout
-- reference, and the purge deleted the only row linking that payment to the student's deal.
-- Now: failed or cancelled orders, and 'created' orders that never reached Checkout (no reference), go after a day.
-- A 'created' order with a Checkout reference is kept 30 days, so it can still be confirmed. Paid orders are kept.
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
  DELETE FROM orders
   WHERE (status IN ('failed', 'cancelled') AND created_at < (p_today - interval '1 day'))
      OR (status = 'created' AND checkout_reference IS NULL AND created_at < (p_today - interval '1 day'))
      OR (status = 'created' AND checkout_reference IS NOT NULL AND created_at < (p_today - interval '30 days'));
  GET DIAGNOSTICS v_orders = ROW_COUNT;

  v_result := jsonb_build_object('identityChecks', v_identity, 'consents', v_consents, 'cardDecisions', v_cards,
                                 'auditEntries', v_audit, 'unpaidOrders', v_orders, 'asOf', p_today);
  INSERT INTO audit_log (student_id, actor, action, detail) VALUES (NULL, 'system', 'retention.purge', v_result);
  RETURN v_result;
END
$$;
