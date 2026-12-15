-- 62-scope-public-role-policies-to-authenticated.sql
--
-- Workspace policies call identity helpers (current_bower_user_id,
-- is_company_member, can_access_property, ...). Those helpers are revoked from
-- `anon` by migrations 46 and 47, but the policies were attached to the
-- PUBLIC role, which includes `anon`. Any anonymous request that touches such
-- a table then fails with "permission denied for function ...".
--
-- Scope those policies to `authenticated` - the same role as every other
-- workspace policy - so anonymous evaluation never reaches the revoked
-- helpers. Anonymous reads simply see no policy and return zero rows.

do $$
declare
  policy_row record;
  affected_count integer := 0;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and 'public' = any(roles)
      and (
        coalesce(qual, '') || ' ' || coalesce(with_check, '') ~*
          '(can_access_property|is_company_member|is_company_admin|company_role|company_member_id|(?<!private\.)current_bower_user_id)'
      )
  loop
    execute format(
      'alter policy %I on %I.%I to authenticated',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
    affected_count := affected_count + 1;
  end loop;

  raise notice 'Scoped % public-role policies to authenticated', affected_count;
end $$;

notify pgrst, 'reload schema';
