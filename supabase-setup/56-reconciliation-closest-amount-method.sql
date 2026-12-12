-- Keep the persisted match-method constraint aligned with the
-- reconciliation engine's supported MatchBy values.
ALTER TABLE public.c2b_transactions
  DROP CONSTRAINT IF EXISTS c2b_transactions_match_method_check;

ALTER TABLE public.c2b_transactions
  ADD CONSTRAINT c2b_transactions_match_method_check
  CHECK (
    match_method = ANY (
      ARRAY[
        'phone'::text,
        'account_ref'::text,
        'amount_property'::text,
        'amount_tenant'::text,
        'closest_amount'::text,
        'manual'::text,
        'unmatched'::text
      ]
    )
  );
