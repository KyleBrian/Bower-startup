-- 35-company-property-write-boundaries.sql
-- Company members can create workspace properties; only the property owner
-- or company administrators/managers can change or delete them.

drop policy if exists "Users can insert their own properties" on public.properties;
create policy properties_insert_workspace
on public.properties for insert to authenticated
with check (
  user_id = private.current_bower_user_id()
  and (
    company_id is null
    or public.is_company_member(company_id, private.current_bower_user_id())
  )
);

drop policy if exists "Users can update their own properties" on public.properties;
create policy properties_update_workspace
on public.properties for update to authenticated
using (
  user_id = private.current_bower_user_id()
  or (
    company_id is not null
    and public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  )
)
with check (
  user_id = private.current_bower_user_id()
  or (
    company_id is not null
    and public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  )
);

drop policy if exists "Users can delete their own properties" on public.properties;
create policy properties_delete_workspace
on public.properties for delete to authenticated
using (
  user_id = private.current_bower_user_id()
  or (
    company_id is not null
    and public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  )
);

notify pgrst, 'reload schema';
