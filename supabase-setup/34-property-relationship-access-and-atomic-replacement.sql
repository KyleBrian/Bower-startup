-- 34-property-relationship-access-and-atomic-replacement.sql
-- Align the property relationship layer with Bower's Firebase identity bridge,
-- company membership model, and existing Contacts directory.

alter table public.contacts
  add column if not exists company_id uuid references public.companies(id) on delete cascade;

create index if not exists contacts_company_idx
  on public.contacts(company_id) where company_id is not null;

-- Replace the initial auth.uid()-based policy: Bower resolves Firebase
-- identities through private.current_bower_user_id().
drop policy if exists property_party_roles_owner_access on public.property_party_roles;
drop policy if exists property_party_roles_select_access on public.property_party_roles;
drop policy if exists property_party_roles_insert_access on public.property_party_roles;
drop policy if exists property_party_roles_update_access on public.property_party_roles;
drop policy if exists property_party_roles_delete_access on public.property_party_roles;

create policy property_party_roles_select_access
on public.property_party_roles for select to authenticated
using (public.can_access_property(property_id));

create policy property_party_roles_insert_access
on public.property_party_roles for insert to authenticated
with check (
  user_id = private.current_bower_user_id()
  and exists (
    select 1 from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (p.company_id is not null and public.company_role(p.company_id) in ('admin','manager'))
      )
  )
  and exists (
    select 1 from public.contacts c
    where c.id = contact_id
      and (
        c.user_id = private.current_bower_user_id()
        or (c.company_id is not null and public.is_company_member(c.company_id, private.current_bower_user_id()))
      )
  )
);

create policy property_party_roles_update_access
on public.property_party_roles for update to authenticated
using (
  exists (
    select 1 from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (p.company_id is not null and public.company_role(p.company_id) in ('admin','manager'))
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
        or (p.company_id is not null and public.company_role(p.company_id) in ('admin','manager'))
      )
  )
);

create policy property_party_roles_delete_access
on public.property_party_roles for delete to authenticated
using (
  exists (
    select 1 from public.properties p
    where p.id = property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (p.company_id is not null and public.company_role(p.company_id) in ('admin','manager'))
      )
  )
);

-- Contacts are private by default. Company-linked contacts are visible to
-- active members of that company; property-linked contacts are visible to
-- principals who can access the corresponding property.
drop policy if exists contacts_select_own on public.contacts;
drop policy if exists contacts_modify_own on public.contacts;

create policy contacts_select_scoped
on public.contacts for select to authenticated
using (
  user_id = private.current_bower_user_id()
  or (company_id is not null and public.is_company_member(company_id, private.current_bower_user_id()))
  or exists (
    select 1 from public.property_party_roles r
    where r.contact_id = contacts.id
      and public.can_access_property(r.property_id)
  )
);

create policy contacts_insert_scoped
on public.contacts for insert to authenticated
with check (
  user_id = private.current_bower_user_id()
  and (
    company_id is null
    or (
      public.is_company_member(company_id, private.current_bower_user_id())
      and public.company_role(company_id) in ('admin','manager','agent')
    )
  )
);

create policy contacts_update_scoped
on public.contacts for update to authenticated
using (
  user_id = private.current_bower_user_id()
  or (company_id is not null and public.company_role(company_id) in ('admin','manager'))
)
with check (
  user_id = private.current_bower_user_id()
  or (company_id is not null and public.company_role(company_id) in ('admin','manager'))
);

create policy contacts_delete_scoped
on public.contacts for delete to authenticated
using (
  user_id = private.current_bower_user_id()
  or (company_id is not null and public.company_role(company_id) in ('admin','manager'))
);

-- A relationship set must be replaced in one transaction so ownership
-- shares can be edited without transiently violating the 100% constraint.
create or replace function public.replace_property_party_roles(
  p_property_id uuid,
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
  v_item jsonb;
  v_contact_id uuid;
  v_role text;
  v_contact_role text;
  v_party_type text;
  v_name text;
  v_email text;
  v_phone text;
  v_company text;
  v_share numeric(5,2);
  v_owner_count integer := 0;
  v_owner_total numeric(7,2) := 0;
  v_matches integer;
  v_ids jsonb := '[]'::jsonb;
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  if jsonb_typeof(p_relationships) <> 'array' or jsonb_array_length(p_relationships) > 50 then
    raise exception 'relationships_must_be_an_array_of_at_most_50_records' using errcode = '22023';
  end if;

  select * into v_property
  from public.properties p
  where p.id = p_property_id
  for update;

  if not found then
    raise exception 'property_not_found' using errcode = 'P0002';
  end if;

  if not (
    v_property.user_id = v_actor
    or (
      v_property.company_id is not null
      and public.company_role(v_property.company_id) in ('admin','manager')
    )
  ) then
    raise exception 'property_relationship_management_forbidden' using errcode = '42501';
  end if;

  for v_item in select value from jsonb_array_elements(p_relationships)
  loop
    v_role := v_item->>'role';
    if v_role not in ('owner','manager','agent','agency') then
      raise exception 'invalid_property_relationship_role' using errcode = '22023';
    end if;

    if v_role = 'owner' then
      v_owner_count := v_owner_count + 1;
      v_share := nullif(v_item->>'ownership_percentage','')::numeric;
      if v_share is null or v_share <= 0 or v_share > 100 then
        raise exception 'owner_share_must_be_between_0_and_100' using errcode = '23514';
      end if;
      v_owner_total := v_owner_total + v_share;
    elsif nullif(v_item->>'ownership_percentage','') is not null then
      raise exception 'only_owners_may_have_ownership_shares' using errcode = '23514';
    end if;
  end loop;

  if v_owner_count > 0 and v_owner_total <> 100 then
    raise exception 'ownership_shares_must_total_exactly_100' using errcode = '23514';
  end if;

  delete from public.property_party_roles
  where property_id = p_property_id;

  for v_item in select value from jsonb_array_elements(p_relationships)
  loop
    v_role := v_item->>'role';
    v_name := nullif(btrim(v_item->>'name'),'');
    v_email := nullif(lower(btrim(v_item->>'email')),'');
    v_phone := nullif(btrim(v_item->>'phone'),'');
    v_company := nullif(btrim(v_item->>'company'),'');
    v_contact_id := nullif(v_item->>'contact_id','')::uuid;

    if v_contact_id is null then
      if v_name is null then
        raise exception 'relationship_name_required' using errcode = '22023';
      end if;

      if v_email is not null then
        select count(*), min(c.id::text)::uuid
          into v_matches, v_contact_id
          from public.contacts c
         where lower(c.email) = v_email
           and (
             c.user_id = v_actor
             or (v_property.company_id is not null and c.company_id = v_property.company_id)
           );
        if v_matches > 1 then
          raise exception 'contact_email_matches_multiple_records_select_existing_contact' using errcode = '23505';
        end if;
      end if;

      if v_contact_id is null then
        v_contact_role := case v_role when 'owner' then 'owner' when 'agent' then 'agent' else 'other' end;
        v_party_type := case when v_role = 'agency' then 'organisation' else 'person' end;
        insert into public.contacts (
          user_id, company_id, name, role, email, phone, company, party_type
        ) values (
          v_actor, v_property.company_id, v_name, v_contact_role, v_email, v_phone, v_company, v_party_type
        ) returning id into v_contact_id;
      end if;
    else
      if not exists (
        select 1 from public.contacts c
        where c.id = v_contact_id
          and (
            c.user_id = v_actor
            or (v_property.company_id is not null and c.company_id = v_property.company_id)
          )
      ) then
        raise exception 'contact_not_available_in_this_workspace' using errcode = '42501';
      end if;
    end if;

    insert into public.property_party_roles (
      user_id, property_id, contact_id, role, ownership_percentage,
      management_scope, is_primary
    ) values (
      v_actor,
      p_property_id,
      v_contact_id,
      v_role,
      case when v_role = 'owner' then nullif(v_item->>'ownership_percentage','')::numeric else null end,
      nullif(btrim(v_item->>'management_scope'),''),
      coalesce((v_item->>'is_primary')::boolean, false)
    );

    v_ids := v_ids || jsonb_build_array(v_contact_id);
  end loop;

  return jsonb_build_object(
    'property_id', p_property_id,
    'relationship_count', jsonb_array_length(p_relationships),
    'contact_ids', v_ids
  );
end;
$$;

revoke all on function public.replace_property_party_roles(uuid,jsonb) from public, anon;
grant execute on function public.replace_property_party_roles(uuid,jsonb) to authenticated;

-- The owner-share trigger must have a deterministic search path.
create or replace function public.check_property_owner_shares()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  target_property uuid;
  owner_count integer;
  share_total numeric(7,2);
begin
  if tg_op = 'DELETE' then
    target_property := old.property_id;
  else
    target_property := new.property_id;
  end if;

  select count(*), coalesce(sum(ownership_percentage), 0)
    into owner_count, share_total
    from public.property_party_roles
   where property_id = target_property and role = 'owner';

  if owner_count > 0 and share_total <> 100 then
    raise exception 'Property ownership percentages must total exactly 100 (currently %)', share_total
      using errcode = '23514';
  end if;
  return null;
end;
$$;

notify pgrst, 'reload schema';
