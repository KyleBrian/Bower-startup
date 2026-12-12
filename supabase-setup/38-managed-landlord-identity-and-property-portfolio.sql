-- 38-managed-landlord-identity-and-property-portfolio.sql
-- Connect legal owner contacts to the existing managed-landlord CRM and
-- landlord communication channel. A property may have multiple owners.

alter table public.managed_landlords
  add column if not exists contact_id uuid references public.contacts(id) on delete set null;

create unique index if not exists managed_landlords_company_contact_uidx
  on public.managed_landlords(company_id, contact_id)
  where contact_id is not null;

create unique index if not exists managed_landlords_id_company_uidx
  on public.managed_landlords(id, company_id);

create table if not exists public.managed_landlord_properties (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  landlord_id uuid not null,
  property_id uuid not null references public.properties(id) on delete cascade,
  property_party_role_id uuid not null unique references public.property_party_roles(id) on delete cascade,
  ownership_percentage numeric(5,2) not null check (ownership_percentage > 0 and ownership_percentage <= 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint managed_landlord_properties_landlord_company_fk
    foreign key (landlord_id, company_id)
    references public.managed_landlords(id, company_id) on delete cascade,
  unique (landlord_id, property_id)
);

create index if not exists managed_landlord_properties_property_idx
  on public.managed_landlord_properties(property_id);
create index if not exists managed_landlord_properties_company_idx
  on public.managed_landlord_properties(company_id, landlord_id);

alter table public.managed_landlord_properties enable row level security;

drop policy if exists managed_landlord_properties_select_company on public.managed_landlord_properties;
create policy managed_landlord_properties_select_company
on public.managed_landlord_properties for select to authenticated
using (
  public.is_company_member(company_id, private.current_bower_user_id())
  or exists (
    select 1 from public.managed_landlords l
    where l.id = landlord_id and l.user_id = private.current_bower_user_id()
  )
);

drop policy if exists managed_landlord_properties_insert_admin on public.managed_landlord_properties;
create policy managed_landlord_properties_insert_admin
on public.managed_landlord_properties for insert to authenticated
with check (
  created_by = private.current_bower_user_id()
  and public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
);

drop policy if exists managed_landlord_properties_update_admin on public.managed_landlord_properties;
create policy managed_landlord_properties_update_admin
on public.managed_landlord_properties for update to authenticated
using (public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager'))
with check (public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager'));

drop policy if exists managed_landlord_properties_delete_admin on public.managed_landlord_properties;
create policy managed_landlord_properties_delete_admin
on public.managed_landlord_properties for delete to authenticated
using (public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager'));

-- Managed landlord records are visible to the company team, while edits
-- remain restricted to administrators and managers.
drop policy if exists managed_landlords_select_company on public.managed_landlords;
create policy managed_landlords_select_company
on public.managed_landlords for select to authenticated
using (
  public.is_company_member(company_id, private.current_bower_user_id())
  or user_id = private.current_bower_user_id()
);

drop policy if exists managed_landlords_modify_company on public.managed_landlords;
create policy managed_landlords_modify_company
on public.managed_landlords for all to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
)
with check (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
);

-- Replace the transaction function so owner records are synchronised into
-- managed_landlords and linked to the property. Existing landlord channels
-- are created by the existing managed_landlords_channel database trigger.
create or replace function public.save_property_management(
  p_property_id uuid,
  p_company_id uuid,
  p_landlord_id uuid,
  p_managing_agent_id uuid,
  p_assigned_member_id uuid,
  p_relationships jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_actor uuid := private.current_bower_user_id();
  v_property public.properties%rowtype;
  v_result jsonb;
  v_owner record;
  v_managed_landlord_id uuid;
  v_primary_landlord_id uuid;
  v_slug text;
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select * into v_property from public.properties p where p.id = p_property_id for update;
  if not found then raise exception 'property_not_found' using errcode = 'P0002'; end if;

  if not (
    v_property.user_id = v_actor
    or (v_property.company_id is not null and public.company_role(v_property.company_id, v_actor) in ('admin','manager'))
  ) then
    raise exception 'property_management_forbidden' using errcode = '42501';
  end if;

  if p_company_id is not null then
    if not public.is_company_member(p_company_id, v_actor) then
      raise exception 'company_membership_required' using errcode = '42501';
    end if;
    if public.company_role(p_company_id, v_actor) not in ('admin','manager') then
      raise exception 'company_admin_or_manager_required' using errcode = '42501';
    end if;
  end if;

  if p_landlord_id is not null and not exists (
    select 1 from public.managed_landlords l
    where l.id = p_landlord_id and l.company_id = p_company_id and l.status = 'active'
  ) then
    raise exception 'landlord_must_belong_to_selected_company' using errcode = '23503';
  end if;

  if p_managing_agent_id is not null and not exists (
    select 1 from public.team_members m
    where m.id = p_managing_agent_id and m.company_id = p_company_id
      and m.status = 'active' and m.accepted_at is not null
  ) then
    raise exception 'managing_agent_must_be_an_active_company_member' using errcode = '23503';
  end if;

  if p_assigned_member_id is not null and not exists (
    select 1 from public.team_members m
    where m.id = p_assigned_member_id and m.company_id = p_company_id
      and m.status = 'active' and m.accepted_at is not null
  ) then
    raise exception 'assigned_member_must_be_an_active_company_member' using errcode = '23503';
  end if;

  update public.properties
     set company_id = p_company_id,
         managing_agent_id = p_managing_agent_id,
         assigned_member_id = p_assigned_member_id,
         updated_at = now()
   where id = p_property_id;

  v_result := public.replace_property_party_roles(p_property_id, coalesce(p_relationships, '[]'::jsonb));

  delete from public.managed_landlord_properties where property_id = p_property_id;

  if p_company_id is not null then
    for v_owner in
      select r.id as relationship_id, r.contact_id, r.ownership_percentage, r.is_primary,
             c.name, c.email, c.phone, c.linked_user_id
        from public.property_party_roles r
        join public.contacts c on c.id = r.contact_id
       where r.property_id = p_property_id and r.role = 'owner'
       order by r.is_primary desc, r.created_at asc
    loop
      v_slug := trim(both '-' from regexp_replace(lower(v_owner.name), '[^a-z0-9]+', '-', 'g'))
                || '-' || substr(v_owner.contact_id::text, 1, 8);

      insert into public.managed_landlords (
        company_id, user_id, name, slug, units, contact_email, contact_phone,
        status, contact_id, contact_role
      ) values (
        p_company_id, v_owner.linked_user_id, v_owner.name, v_slug, 0,
        v_owner.email, v_owner.phone, 'active', v_owner.contact_id, 'owner'
      )
      on conflict (company_id, contact_id) where contact_id is not null
      do update set
        name = excluded.name,
        contact_email = excluded.contact_email,
        contact_phone = excluded.contact_phone,
        user_id = coalesce(excluded.user_id, managed_landlords.user_id),
        status = case when managed_landlords.status = 'offboarded' then 'active' else managed_landlords.status end
      returning id into v_managed_landlord_id;

      insert into public.managed_landlord_properties (
        company_id, landlord_id, property_id, property_party_role_id,
        ownership_percentage, created_by
      ) values (
        p_company_id, v_managed_landlord_id, p_property_id, v_owner.relationship_id,
        v_owner.ownership_percentage, v_actor
      );

      if v_primary_landlord_id is null then
        v_primary_landlord_id := v_managed_landlord_id;
      end if;
    end loop;
  end if;

  update public.properties
     set landlord_id = coalesce(v_primary_landlord_id, case when p_company_id is null then null else p_landlord_id end)
   where id = p_property_id;

  return v_result || jsonb_build_object(
    'company_id', p_company_id,
    'landlord_id', coalesce(v_primary_landlord_id, case when p_company_id is null then null else p_landlord_id end),
    'managing_agent_id', p_managing_agent_id,
    'assigned_member_id', p_assigned_member_id
  );
end;
$$;

revoke all on function public.save_property_management(uuid,uuid,uuid,uuid,uuid,jsonb) from public, anon;
grant execute on function public.save_property_management(uuid,uuid,uuid,uuid,uuid,jsonb) to authenticated;

notify pgrst, 'reload schema';
