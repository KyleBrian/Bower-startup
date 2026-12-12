-- 41-managed-landlord-property-owner-policy.sql
-- Preserve property-owner ability to remove/review their own portfolio links
-- when a property is transferred out of a company workspace.

drop policy if exists managed_landlord_properties_select_company on public.managed_landlord_properties;
create policy managed_landlord_properties_select_company
on public.managed_landlord_properties for select to authenticated
using (
  public.is_company_member(company_id, private.current_bower_user_id())
  or exists (
    select 1 from public.managed_landlords l
    where l.id = landlord_id and l.user_id = private.current_bower_user_id()
  )
  or exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = private.current_bower_user_id()
  )
);

drop policy if exists managed_landlord_properties_update_admin on public.managed_landlord_properties;
create policy managed_landlord_properties_update_admin
on public.managed_landlord_properties for update to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  or exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = private.current_bower_user_id()
  )
)
with check (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  or exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = private.current_bower_user_id()
  )
);

drop policy if exists managed_landlord_properties_delete_admin on public.managed_landlord_properties;
create policy managed_landlord_properties_delete_admin
on public.managed_landlord_properties for delete to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  or exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = private.current_bower_user_id()
  )
);

notify pgrst, 'reload schema';
