-- Atomic, user-scoped reconciliation actions.
-- These functions run as the caller (SECURITY INVOKER) and rely on the
-- existing Bower identity mapping and row-level security policies.

DROP POLICY IF EXISTS reconciliation_audit_insert_own ON public.reconciliation_audit;
CREATE POLICY reconciliation_audit_insert_own
  ON public.reconciliation_audit
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = private.current_bower_user_id()
    AND EXISTS (
      SELECT 1
      FROM public.c2b_transactions AS c2b
      WHERE c2b.id = c2b_transaction_id
        AND c2b.user_id = private.current_bower_user_id()
    )
    AND (
      matched_tenant_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.tenants AS tenant
        JOIN public.properties AS property ON property.id = tenant.property_id
        WHERE tenant.id = matched_tenant_id
          AND property.user_id = private.current_bower_user_id()
      )
    )
  );

CREATE OR REPLACE FUNCTION public.reconciliation_reject_many(
  p_trans_ids text[],
  p_note text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := private.current_bower_user_id();
  v_count integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated Bower identity required' USING ERRCODE = '42501';
  END IF;
  IF coalesce(array_length(p_trans_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'At least one transaction is required' USING ERRCODE = '22023';
  END IF;

  WITH changed AS (
    UPDATE public.c2b_transactions
    SET matched_tenant_id = NULL,
        match_method = 'unmatched',
        match_confidence = 0,
        match_status = 'unmatched'
    WHERE user_id = v_user_id
      AND trans_id = ANY(p_trans_ids)
    RETURNING id
  )
  INSERT INTO public.reconciliation_audit (
    user_id, c2b_transaction_id, decision, matched_tenant_id, confidence, notes
  )
  SELECT
    v_user_id,
    changed.id,
    'rejected',
    NULL,
    0,
    coalesce(nullif(btrim(p_note), ''), 'Bulk rejected during reconciliation review')
  FROM changed;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reconciliation_save_decision(
  p_trans_id text,
  p_decision text,
  p_tenant_id uuid DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := private.current_bower_user_id();
  v_transaction_id uuid;
  v_tenant_id uuid;
  v_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated Bower identity required' USING ERRCODE = '42501';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('matched', 'rejected') THEN
    RAISE EXCEPTION 'Unsupported reconciliation decision' USING ERRCODE = '22023';
  END IF;

  SELECT id, matched_tenant_id
    INTO v_transaction_id, v_tenant_id
  FROM public.c2b_transactions
  WHERE trans_id = p_trans_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF v_transaction_id IS NULL THEN
    RAISE EXCEPTION 'Transaction not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_decision = 'matched' THEN
    v_tenant_id := coalesce(p_tenant_id, v_tenant_id);
    IF v_tenant_id IS NULL OR NOT EXISTS (
      SELECT 1
      FROM public.tenants AS tenant
      JOIN public.properties AS property ON property.id = tenant.property_id
      WHERE tenant.id = v_tenant_id
        AND property.user_id = v_user_id
    ) THEN
      RAISE EXCEPTION 'Tenant is not available in this workspace' USING ERRCODE = '42501';
    END IF;
    v_status := 'matched';
  ELSE
    v_tenant_id := NULL;
    v_status := 'unmatched';
  END IF;

  UPDATE public.c2b_transactions
  SET matched_tenant_id = v_tenant_id,
      match_method = CASE WHEN p_decision = 'matched' THEN 'manual' ELSE 'unmatched' END,
      match_confidence = CASE WHEN p_decision = 'matched' THEN 1 ELSE 0 END,
      match_status = v_status
  WHERE id = v_transaction_id
    AND user_id = v_user_id;

  INSERT INTO public.reconciliation_audit (
    user_id, c2b_transaction_id, decision, matched_tenant_id, confidence, notes
  ) VALUES (
    v_user_id,
    v_transaction_id,
    p_decision,
    v_tenant_id,
    CASE WHEN p_decision = 'matched' THEN 1 ELSE 0 END,
    coalesce(nullif(btrim(p_note), ''), 'Manual ' || p_decision || ' decision')
  );

  RETURN v_transaction_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reconciliation_save_match(
  p_trans_id text,
  p_tenant_id uuid,
  p_match_method text,
  p_match_confidence numeric,
  p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := private.current_bower_user_id();
  v_transaction_id uuid;
  v_decision text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated Bower identity required' USING ERRCODE = '42501';
  END IF;
  IF p_match_confidence IS NULL OR p_match_confidence < 0 OR p_match_confidence > 1 THEN
    RAISE EXCEPTION 'Match confidence must be between zero and one' USING ERRCODE = '22023';
  END IF;
  IF p_match_method IS NULL OR p_match_method NOT IN ('phone', 'account_ref', 'amount_property', 'amount_tenant', 'closest_amount', 'manual', 'unmatched') THEN
    RAISE EXCEPTION 'Unsupported reconciliation match method' USING ERRCODE = '22023';
  END IF;
  IF p_tenant_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.tenants AS tenant
    JOIN public.properties AS property ON property.id = tenant.property_id
    WHERE tenant.id = p_tenant_id
      AND property.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'Tenant is not available in this workspace' USING ERRCODE = '42501';
  END IF;

  UPDATE public.c2b_transactions
  SET matched_tenant_id = p_tenant_id,
      match_method = coalesce(nullif(p_match_method, ''), 'unmatched'),
      match_confidence = p_match_confidence,
      match_status = CASE WHEN p_tenant_id IS NULL THEN 'unmatched' ELSE 'matched' END
  WHERE trans_id = p_trans_id
    AND user_id = v_user_id
  RETURNING id INTO v_transaction_id;

  IF v_transaction_id IS NULL THEN
    RAISE EXCEPTION 'Transaction not found' USING ERRCODE = 'P0002';
  END IF;

  v_decision := CASE WHEN p_tenant_id IS NULL THEN 'unmatched' ELSE 'matched' END;
  INSERT INTO public.reconciliation_audit (
    user_id, c2b_transaction_id, decision, matched_tenant_id, confidence, notes
  ) VALUES (
    v_user_id, v_transaction_id, v_decision, p_tenant_id,
    p_match_confidence, coalesce(p_notes, '')
  );

  RETURN v_transaction_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.reconciliation_reject_many(text[], text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reconciliation_save_decision(text, text, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reconciliation_save_match(text, uuid, text, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconciliation_reject_many(text[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reconciliation_save_decision(text, text, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reconciliation_save_match(text, uuid, text, numeric, text) TO authenticated;
