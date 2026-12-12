-- 37-property-relationship-company-read-scope.sql
-- Company workspace members inherit read access to relationship records
-- for properties in that workspace, consistent with properties_select_company.

drop policy if exists property_party_roles_select_access on public.property_party_roles;
create policy property_party_roles_select_access
on public.property_party_roles for select to authenticated
using (
  exists (
    select 1
    from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (
          p.company_id is not null
          and public.is_company_member(p.company_id, private.current_bower_user_id())
        )
        or public.can_access_property(p.id)
      )
  )
);

notify pgrst, 'reload schema';
