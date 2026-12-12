-- 39-property-access-for-all-linked-landlords.sql
-- Extend the canonical property-access predicate to include company-owned
-- portfolios and every legal owner linked through managed_landlord_properties.

create or replace function public.can_access_property(target_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select exists (
    select 1
    from public.properties p
    where p.id = target_property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (
          p.company_id is not null
          and public.is_company_member(p.company_id, private.current_bower_user_id())
        )
        or (
          p.landlord_id is not null
          and exists (
            select 1
            from public.managed_landlords ml
            where ml.id = p.landlord_id
              and ml.user_id = private.current_bower_user_id()
          )
        )
        or exists (
          select 1
          from public.managed_landlord_properties mlp
          join public.managed_landlords ml on ml.id = mlp.landlord_id
          where mlp.property_id = p.id
            and ml.user_id = private.current_bower_user_id()
        )
        or (
          p.managing_agent_id is not null
          and exists (
            select 1
            from public.team_members tm
            where tm.id = p.managing_agent_id
              and tm.user_id = private.current_bower_user_id()
              and tm.status = 'active'
              and tm.accepted_at is not null
          )
        )
      )
  );
$function$;

revoke all on function public.can_access_property(uuid) from public, anon;
grant execute on function public.can_access_property(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
