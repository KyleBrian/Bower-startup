-- 48-break-contact-property-rls-recursion.sql
-- The property-role INSERT policy must not query Contacts through its RLS
-- policy, because Contacts reads property_party_roles for linked visibility.
-- Resolve the relationship check inside a private SECURITY DEFINER predicate.

create or replace function private.can_link_contact_to_property(
  p_contact_id uuid,
  p_property_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select exists (
    select 1
    from public.contacts c
    join public.properties p on p.id = p_property_id
    where c.id = p_contact_id
      and (
        (
          c.user_id = private.current_bower_user_id()
          and (c.company_id is null or c.company_id = p.company_id)
        )
        or (
          p.company_id is not null
          and c.company_id = p.company_id
          and public.is_company_member(p.company_id, private.current_bower_user_id())
        )
      )
  );
$function$;

revoke all on function private.can_link_contact_to_property(uuid,uuid) from public, anon;
grant execute on function private.can_link_contact_to_property(uuid,uuid) to authenticated, service_role;

drop policy if exists property_party_roles_insert_access on public.property_party_roles;
create policy property_party_roles_insert_access
on public.property_party_roles for insert to authenticated
with check (
  user_id = private.current_bower_user_id()
  and exists (
    select 1 from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (p.company_id is not null and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager'))
      )
  )
  and private.can_link_contact_to_property(contact_id, property_id)
);

drop policy if exists property_party_roles_update_access on public.property_party_roles;
create policy property_party_roles_update_access
on public.property_party_roles for update to authenticated
using (
  exists (
    select 1 from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (p.company_id is not null and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager'))
      )
  )
)
with check (
  user_id = private.current_bower_user_id()
  and exists (
    select 1 from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (p.company_id is not null and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager'))
      )
  )
  and private.can_link_contact_to_property(contact_id, property_id)
);

notify pgrst, 'reload schema';
