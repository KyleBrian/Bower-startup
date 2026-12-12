-- 50-property-units-and-multi-company-management-agreements.sql
-- Adds a real unit model and scoped, fee-bearing management agreements.
-- Existing property.company_id remains the primary workspace link; this
-- table supports additional agencies with explicit unit/service scopes.

create table if not exists public.property_units (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  unit_code text not null,
  name text,
  unit_type text not null default 'residential'
    check (unit_type in ('residential','commercial','office','retail','industrial','parking','storage','other')),
  floor_label text,
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  bathrooms numeric(4,1) check (bathrooms is null or bathrooms >= 0),
  area_sqft numeric(12,2) check (area_sqft is null or area_sqft > 0),
  rent_amount numeric(12,2) check (rent_amount is null or rent_amount >= 0),
  deposit_amount numeric(12,2) check (deposit_amount is null or deposit_amount >= 0),
  status text not null default 'vacant'
    check (status in ('vacant','occupied','maintenance','inactive')),
  amenities text[] not null default '{}',
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint property_units_property_code_uidx unique(property_id, unit_code)
);

create index if not exists property_units_property_idx on public.property_units(property_id);
create index if not exists property_units_status_idx on public.property_units(property_id, status);

create table if not exists public.property_management_arrangements (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  unit_id uuid references public.property_units(id) on delete restrict,
  company_id uuid not null references public.companies(id) on delete restrict,
  agreement_reference text,
  service_scope text[] not null default '{}',
  fee_model text not null default 'none'
    check (fee_model in ('percentage','fixed','hybrid','per_unit','none')),
  fee_percentage numeric(5,2),
  fixed_fee_amount numeric(12,2),
  per_unit_fee_amount numeric(12,2),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  billing_frequency text not null default 'monthly'
    check (billing_frequency in ('monthly','quarterly','annually','one_off')),
  effective_from date not null default current_date,
  effective_to date,
  status text not null default 'pending'
    check (status in ('pending','active','paused','expired','terminated')),
  lead_member_id uuid references public.team_members(id) on delete set null,
  assigned_member_id uuid references public.team_members(id) on delete set null,
  agreement_document_id uuid references public.documents(id) on delete set null,
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint property_management_arrangements_dates_check
    check (effective_to is null or effective_to >= effective_from),
  constraint property_management_arrangements_scope_check
    check (service_scope <@ array[
      'leasing','rent_collection','tenant_relations','maintenance','inspections',
      'accounting','compliance','marketing','renewals','reporting'
    ]::text[]),
  constraint property_management_arrangements_fee_check check (
    (fee_model = 'none' and fee_percentage is null and fixed_fee_amount is null and per_unit_fee_amount is null)
    or (fee_model = 'percentage' and fee_percentage > 0 and fee_percentage <= 100 and fixed_fee_amount is null and per_unit_fee_amount is null)
    or (fee_model = 'fixed' and fixed_fee_amount > 0 and fee_percentage is null and per_unit_fee_amount is null)
    or (fee_model = 'hybrid' and fee_percentage > 0 and fee_percentage <= 100 and fixed_fee_amount > 0 and per_unit_fee_amount is null)
    or (fee_model = 'per_unit' and per_unit_fee_amount > 0 and fee_percentage is null and fixed_fee_amount is null)
  )
);

create index if not exists property_management_arrangements_property_idx
  on public.property_management_arrangements(property_id, status);
create index if not exists property_management_arrangements_company_idx
  on public.property_management_arrangements(company_id, status);
create index if not exists property_management_arrangements_unit_idx
  on public.property_management_arrangements(unit_id) where unit_id is not null;
create unique index if not exists property_management_arrangements_company_ref_uidx
  on public.property_management_arrangements(company_id, agreement_reference)
  where agreement_reference is not null;

-- Every operational record can now point to a specific property unit.
alter table public.tenants add column if not exists unit_id uuid references public.property_units(id) on delete restrict;
alter table public.tenants add column if not exists management_arrangement_id uuid references public.property_management_arrangements(id) on delete set null;
alter table public.rent_payments add column if not exists unit_id uuid references public.property_units(id) on delete restrict;
alter table public.rent_payments add column if not exists management_arrangement_id uuid references public.property_management_arrangements(id) on delete set null;
alter table public.maintenance_requests add column if not exists unit_id uuid references public.property_units(id) on delete restrict;
alter table public.maintenance_requests add column if not exists management_arrangement_id uuid references public.property_management_arrangements(id) on delete set null;
alter table public.damages add column if not exists unit_id uuid references public.property_units(id) on delete restrict;
alter table public.damages add column if not exists management_arrangement_id uuid references public.property_management_arrangements(id) on delete set null;
alter table public.documents add column if not exists unit_id uuid references public.property_units(id) on delete restrict;
alter table public.documents add column if not exists management_arrangement_id uuid references public.property_management_arrangements(id) on delete set null;
alter table public.expenses add column if not exists unit_id uuid references public.property_units(id) on delete restrict;
alter table public.expenses add column if not exists management_arrangement_id uuid references public.property_management_arrangements(id) on delete set null;

create index if not exists tenants_unit_idx on public.tenants(unit_id) where unit_id is not null;
create index if not exists rent_payments_unit_idx on public.rent_payments(unit_id) where unit_id is not null;
create index if not exists maintenance_requests_unit_idx on public.maintenance_requests(unit_id) where unit_id is not null;
create index if not exists damages_unit_idx on public.damages(unit_id) where unit_id is not null;
create index if not exists documents_unit_idx on public.documents(unit_id) where unit_id is not null;
create index if not exists expenses_unit_idx on public.expenses(unit_id) where unit_id is not null;
create index if not exists tenants_management_arrangement_idx on public.tenants(management_arrangement_id) where management_arrangement_id is not null;
create index if not exists rent_payments_management_arrangement_idx on public.rent_payments(management_arrangement_id) where management_arrangement_id is not null;
create index if not exists maintenance_requests_management_arrangement_idx on public.maintenance_requests(management_arrangement_id) where management_arrangement_id is not null;
create index if not exists damages_management_arrangement_idx on public.damages(management_arrangement_id) where management_arrangement_id is not null;
create index if not exists documents_management_arrangement_idx on public.documents(management_arrangement_id) where management_arrangement_id is not null;
create index if not exists expenses_management_arrangement_idx on public.expenses(management_arrangement_id) where management_arrangement_id is not null;

-- Company managers assigned through an active management agreement can
-- manage the property's units and operations. Reads are granted separately.
create or replace function private.can_manage_property(target_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select exists (
    select 1 from public.properties p
    where p.id = target_property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (
          p.company_id is not null
          and not exists (
            select 1 from public.property_management_arrangements a
            where a.property_id = p.id and a.status = 'active'
          )
          and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager')
        )
        or exists (
          select 1 from public.property_management_arrangements a
          where a.property_id = p.id
            and a.unit_id is null
            and cardinality(a.service_scope) = 0
            and a.status = 'active'
            and public.company_role(a.company_id, private.current_bower_user_id()) in ('admin','manager')
        )
      )
  );
$function$;

revoke all on function private.can_manage_property(uuid) from public, anon;
grant execute on function private.can_manage_property(uuid) to authenticated, service_role;

create or replace function private.can_access_property(target_property_id uuid)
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
            select 1 from public.managed_landlords ml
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
            select 1 from public.team_members tm
            where tm.id = p.managing_agent_id
              and tm.user_id = private.current_bower_user_id()
              and tm.status = 'active'
              and tm.accepted_at is not null
          )
        )
        or exists (
          select 1 from public.property_management_arrangements a
          where a.property_id = p.id
            and a.status = 'active'
            and public.is_company_member(a.company_id, private.current_bower_user_id())
        )
      )
  );
$function$;

revoke all on function private.can_access_property(uuid) from public, anon;
grant execute on function private.can_access_property(uuid) to authenticated, service_role;

create or replace function private.can_access_property_unit(
  p_property_id uuid,
  p_unit_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select exists (
    select 1 from public.properties p
    where p.id = p_property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (
          p.company_id is not null
          and not exists (select 1 from public.property_management_arrangements a where a.property_id = p.id and a.status = 'active')
          and public.is_company_member(p.company_id, private.current_bower_user_id())
        )
        or exists (
          select 1 from public.property_management_arrangements a
          where a.property_id = p.id and a.status = 'active'
            and public.is_company_member(a.company_id, private.current_bower_user_id())
            and (a.unit_id is null or a.unit_id = p_unit_id)
        )
      )
  );
$function$;

create or replace function private.can_access_property_service(
  p_property_id uuid,
  p_unit_id uuid,
  p_services text[]
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select exists (
    select 1 from public.properties p
    where p.id = p_property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (
          p.company_id is not null
          and not exists (select 1 from public.property_management_arrangements a where a.property_id = p.id and a.status = 'active')
          and public.is_company_member(p.company_id, private.current_bower_user_id())
        )
        or exists (
          select 1 from public.property_management_arrangements a
          where a.property_id = p.id and a.status = 'active'
            and public.is_company_member(a.company_id, private.current_bower_user_id())
            and (a.unit_id is null or (p_unit_id is not null and a.unit_id = p_unit_id))
            and (
              cardinality(a.service_scope) = 0
              or a.service_scope && coalesce(p_services, '{}'::text[])
            )
        )
      )
  );
$function$;

create or replace function private.can_manage_property_service(
  p_property_id uuid,
  p_unit_id uuid,
  p_services text[]
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select exists (
    select 1 from public.properties p
    where p.id = p_property_id
      and (
        p.user_id = private.current_bower_user_id()
        or (
          p.company_id is not null
          and not exists (
            select 1 from public.property_management_arrangements a
            where a.property_id = p.id and a.status = 'active'
          )
          and (
            public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager')
            or (
              public.company_role(p.company_id, private.current_bower_user_id()) = 'agent'
              and coalesce(p_services, '{}'::text[]) && array['leasing','tenant_relations','maintenance','inspections']::text[]
            )
            or (
              public.company_role(p.company_id, private.current_bower_user_id()) = 'accountant'
              and coalesce(p_services, '{}'::text[]) && array['rent_collection','accounting']::text[]
            )
          )
        )
        or exists (
          select 1 from public.property_management_arrangements a
          where a.property_id = p.id and a.status = 'active'
            and (
              public.company_role(a.company_id, private.current_bower_user_id()) in ('admin','manager')
              or (
                public.company_role(a.company_id, private.current_bower_user_id()) = 'agent'
                and coalesce(p_services, '{}'::text[]) && array['leasing','tenant_relations','maintenance','inspections']::text[]
              )
              or (
                public.company_role(a.company_id, private.current_bower_user_id()) = 'accountant'
                and coalesce(p_services, '{}'::text[]) && array['rent_collection','accounting']::text[]
              )
            )
            and (a.unit_id is null or (p_unit_id is not null and a.unit_id = p_unit_id))
            and (
              cardinality(a.service_scope) = 0
              or a.service_scope && coalesce(p_services, '{}'::text[])
            )
        )
      )
  );
$function$;

revoke all on function private.can_access_property_unit(uuid,uuid) from public, anon;
revoke all on function private.can_access_property_service(uuid,uuid,text[]) from public, anon;
revoke all on function private.can_manage_property_service(uuid,uuid,text[]) from public, anon;
grant execute on function private.can_access_property_unit(uuid,uuid) to authenticated, service_role;
grant execute on function private.can_access_property_service(uuid,uuid,text[]) to authenticated, service_role;
grant execute on function private.can_manage_property_service(uuid,uuid,text[]) to authenticated, service_role;

create or replace function public.can_access_property(target_property_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select private.can_access_property(target_property_id);
$function$;

revoke all on function public.can_access_property(uuid) from public, anon;
grant execute on function public.can_access_property(uuid) to authenticated, service_role;

-- Enforce that every unit reference belongs to the same property.
create or replace function public.validate_unit_property_link()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_unit_property_id uuid;
  v_unit_status text;
begin
  if new.unit_id is null then return new; end if;

  select u.property_id, u.status into v_unit_property_id, v_unit_status
    from public.property_units u
   where u.id = new.unit_id;

  if not found then
    raise exception 'unit_not_found' using errcode = '23503';
  end if;

  if v_unit_status = 'inactive' then
    raise exception 'cannot_assign_records_to_retired_unit' using errcode = '23514';
  end if;

  if new.property_id is null then
    new.property_id := v_unit_property_id;
  elsif new.property_id <> v_unit_property_id then
    raise exception 'unit_must_belong_to_selected_property' using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function public.sync_tenant_unit_context()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant_property_id uuid;
  v_tenant_unit_id uuid;
begin
  if new.tenant_id is null then return new; end if;

  select t.property_id, t.unit_id
    into v_tenant_property_id, v_tenant_unit_id
    from public.tenants t
   where t.id = new.tenant_id;

  if not found then
    raise exception 'tenant_not_found' using errcode = '23503';
  end if;

  if v_tenant_property_id is null and new.property_id is not null then
    raise exception 'tenant_is_not_assigned_to_a_property' using errcode = '23514';
  elsif new.property_id is null then
    new.property_id := v_tenant_property_id;
  elsif new.property_id <> v_tenant_property_id then
    raise exception 'tenant_and_record_property_must_match' using errcode = '23514';
  end if;

  if v_tenant_unit_id is null and new.unit_id is not null then
    raise exception 'property_level_tenant_cannot_be_linked_to_a_unit_record' using errcode = '23514';
  elsif new.unit_id is null then
    new.unit_id := v_tenant_unit_id;
  elsif new.unit_id <> v_tenant_unit_id then
    raise exception 'tenant_and_record_unit_must_match' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists tenants_unit_property_guard on public.tenants;
create trigger tenants_unit_property_guard
before insert or update of property_id, unit_id on public.tenants
for each row execute function public.validate_unit_property_link();

drop trigger if exists rent_payments_tenant_unit_sync on public.rent_payments;
create trigger rent_payments_tenant_unit_sync
before insert or update of tenant_id, property_id, unit_id on public.rent_payments
for each row execute function public.sync_tenant_unit_context();

drop trigger if exists rent_payments_unit_property_guard on public.rent_payments;
create trigger rent_payments_unit_property_guard
before insert or update of property_id, unit_id on public.rent_payments
for each row execute function public.validate_unit_property_link();


drop trigger if exists maintenance_requests_tenant_unit_sync on public.maintenance_requests;
create trigger maintenance_requests_tenant_unit_sync
before insert or update of tenant_id, property_id, unit_id on public.maintenance_requests
for each row execute function public.sync_tenant_unit_context();

drop trigger if exists maintenance_requests_unit_property_guard on public.maintenance_requests;
create trigger maintenance_requests_unit_property_guard
before insert or update of property_id, unit_id on public.maintenance_requests
for each row execute function public.validate_unit_property_link();


drop trigger if exists damages_tenant_unit_sync on public.damages;
create trigger damages_tenant_unit_sync
before insert or update of tenant_id, property_id, unit_id on public.damages
for each row execute function public.sync_tenant_unit_context();

drop trigger if exists damages_unit_property_guard on public.damages;
create trigger damages_unit_property_guard
before insert or update of property_id, unit_id on public.damages
for each row execute function public.validate_unit_property_link();


drop trigger if exists documents_tenant_unit_sync on public.documents;
create trigger documents_tenant_unit_sync
before insert or update of tenant_id, property_id, unit_id on public.documents
for each row execute function public.sync_tenant_unit_context();

drop trigger if exists documents_unit_property_guard on public.documents;
create trigger documents_unit_property_guard
before insert or update of property_id, unit_id on public.documents
for each row execute function public.validate_unit_property_link();


drop trigger if exists expenses_unit_property_guard on public.expenses;
create trigger expenses_unit_property_guard
before insert or update of property_id, unit_id on public.expenses
for each row execute function public.validate_unit_property_link();


-- Attach each operational record to the active agreement that owns its
-- unit/service scope. A caller may specify an agreement explicitly; otherwise
-- the database resolves the unique non-overlapping active agreement.
revoke all on function public.sync_tenant_unit_context() from public, anon, authenticated;

create or replace function public.assign_management_arrangement_to_record()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_services text[];
  v_primary_company_id uuid;
  v_record_company_id uuid;
  v_assigned_member_id uuid;
  v_arrangement public.property_management_arrangements%rowtype;
begin
  if new.property_id is null then
    new.management_arrangement_id := null;
    return new;
  end if;

  v_assigned_member_id := nullif(to_jsonb(new)->>'assigned_member_id','')::uuid;

  v_services := case tg_table_name
    when 'tenants' then array['leasing','tenant_relations']::text[]
    when 'rent_payments' then array['rent_collection','accounting']::text[]
    when 'maintenance_requests' then array['maintenance','inspections']::text[]
    when 'damages' then array['maintenance','inspections']::text[]
    when 'expenses' then array['accounting']::text[]
    else null
  end;

  if new.management_arrangement_id is not null then
    select * into v_arrangement
      from public.property_management_arrangements a
     where a.id = new.management_arrangement_id
       and a.property_id = new.property_id
       and a.status = 'active'
       and (a.unit_id is null or a.unit_id = new.unit_id)
       and (
         cardinality(a.service_scope) = 0
         or v_services is null
         or a.service_scope && v_services
       );
    if not found then
      raise exception 'management_arrangement_does_not_cover_record_scope' using errcode = '23514';
    end if;
  elsif v_services is not null then
    select * into v_arrangement
      from public.property_management_arrangements a
     where a.property_id = new.property_id
       and a.status = 'active'
       and (a.unit_id is null or (new.unit_id is not null and a.unit_id = new.unit_id))
       and (cardinality(a.service_scope) = 0 or a.service_scope && v_services)
     order by (a.unit_id is not null) desc
     limit 1;
  end if;

  if tg_table_name in ('tenants','maintenance_requests') then
    if v_arrangement.id is not null then
      v_record_company_id := v_arrangement.company_id;
      new.management_arrangement_id := v_arrangement.id;
      if v_assigned_member_id is null then
        v_assigned_member_id := v_arrangement.assigned_member_id;
      end if;
    else
      select p.company_id into v_primary_company_id
        from public.properties p where p.id = new.property_id;
      v_record_company_id := v_primary_company_id;
    end if;

    if v_assigned_member_id is not null and (
      v_record_company_id is null
      or not exists (
        select 1 from public.team_members m
        where m.id = v_assigned_member_id and m.company_id = v_record_company_id
          and m.status = 'active' and m.accepted_at is not null
      )
    ) then
      raise exception 'assigned_member_must_be_active_member_of_management_company' using errcode = '23503';
    end if;

    new := jsonb_populate_record(new, jsonb_build_object(
      'company_id', v_record_company_id,
      'assigned_member_id', v_assigned_member_id
    ));
  elsif v_arrangement.id is not null then
    new.management_arrangement_id := v_arrangement.id;
  end if;

  return new;
end;
$function$;

drop trigger if exists zz_tenants_management_arrangement_assign on public.tenants;
create trigger zz_tenants_management_arrangement_assign
before insert or update of property_id, unit_id, management_arrangement_id on public.tenants
for each row execute function public.assign_management_arrangement_to_record();

drop trigger if exists zz_rent_payments_management_arrangement_assign on public.rent_payments;
create trigger zz_rent_payments_management_arrangement_assign
before insert or update of tenant_id, property_id, unit_id, management_arrangement_id on public.rent_payments
for each row execute function public.assign_management_arrangement_to_record();

drop trigger if exists zz_maintenance_requests_management_arrangement_assign on public.maintenance_requests;
create trigger zz_maintenance_requests_management_arrangement_assign
before insert or update of tenant_id, property_id, unit_id, management_arrangement_id on public.maintenance_requests
for each row execute function public.assign_management_arrangement_to_record();

drop trigger if exists zz_damages_management_arrangement_assign on public.damages;
create trigger zz_damages_management_arrangement_assign
before insert or update of tenant_id, property_id, unit_id, management_arrangement_id on public.damages
for each row execute function public.assign_management_arrangement_to_record();

drop trigger if exists zz_documents_management_arrangement_assign on public.documents;
create trigger zz_documents_management_arrangement_assign
before insert or update of tenant_id, property_id, unit_id, management_arrangement_id on public.documents
for each row execute function public.assign_management_arrangement_to_record();

drop trigger if exists zz_expenses_management_arrangement_assign on public.expenses;
create trigger zz_expenses_management_arrangement_assign
before insert or update of property_id, unit_id, management_arrangement_id on public.expenses
for each row execute function public.assign_management_arrangement_to_record();

revoke all on function public.assign_management_arrangement_to_record() from public, anon, authenticated;

-- Validate the agency, assigned staff, unit scope and non-overlapping
-- service/date scopes for every management agreement.
create or replace function public.guard_property_management_arrangement()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_actor uuid := private.current_bower_user_id();
  v_property public.properties%rowtype;
  v_conflict uuid;
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select * into v_property from public.properties p where p.id = new.property_id;
  if not found then raise exception 'property_not_found' using errcode = 'P0002'; end if;

  if public.company_role(new.company_id, v_actor) not in ('admin','manager') then
    raise exception 'management_agreement_requires_company_admin_or_manager' using errcode = '42501';
  end if;

  if not (
    v_property.user_id = v_actor
    or (
      v_property.company_id is not null
      and public.company_role(v_property.company_id, v_actor) in ('admin','manager')
    )
    or private.can_access_property(new.property_id)
  ) then
    raise exception 'property_management_agreement_not_authorised' using errcode = '42501';
  end if;

  if new.unit_id is not null and not exists (
    select 1 from public.property_units u
    where u.id = new.unit_id and u.property_id = new.property_id
  ) then
    raise exception 'agreement_unit_must_belong_to_property' using errcode = '23514';
  end if;

  if new.lead_member_id is not null and not exists (
    select 1 from public.team_members m
    where m.id = new.lead_member_id and m.company_id = new.company_id
      and m.status = 'active' and m.accepted_at is not null
  ) then
    raise exception 'lead_member_must_be_active_member_of_agency' using errcode = '23503';
  end if;

  if new.assigned_member_id is not null and not exists (
    select 1 from public.team_members m
    where m.id = new.assigned_member_id and m.company_id = new.company_id
      and m.status = 'active' and m.accepted_at is not null
  ) then
    raise exception 'assigned_member_must_be_active_member_of_agency' using errcode = '23503';
  end if;

  if new.status in ('pending','active') then
    select a.id into v_conflict
      from public.property_management_arrangements a
     where a.property_id = new.property_id
       and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
       and a.status in ('pending','active')
       and daterange(a.effective_from, coalesce(a.effective_to, 'infinity'::date), '[]')
           && daterange(new.effective_from, coalesce(new.effective_to, 'infinity'::date), '[]')
       and (a.unit_id is null or new.unit_id is null or a.unit_id = new.unit_id)
       and (
         cardinality(a.service_scope) = 0
         or cardinality(new.service_scope) = 0
         or a.service_scope && new.service_scope
       )
     limit 1;

    if v_conflict is not null then
      raise exception 'management_agreement_scope_overlaps_existing_agreement: %', v_conflict
        using errcode = '23P01';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_property_management_arrangement() from public, anon, authenticated;

drop trigger if exists property_management_arrangement_guard on public.property_management_arrangements;
create trigger property_management_arrangement_guard
before insert or update on public.property_management_arrangements
for each row execute function public.guard_property_management_arrangement();

-- Every company with an active management agreement can read the base
-- property record; service and unit data remain restricted by narrower helpers.
drop policy if exists properties_select_relationship_access on public.properties;
create policy properties_select_relationship_access
on public.properties for select to authenticated
using (public.can_access_property(id));

alter table public.property_units enable row level security;
alter table public.property_management_arrangements enable row level security;

drop policy if exists property_units_select_access on public.property_units;
create policy property_units_select_access
on public.property_units for select to authenticated
using (public.can_access_property(property_id));

drop policy if exists property_units_manage_access on public.property_units;
create policy property_units_manage_access
on public.property_units for all to authenticated
using (private.can_manage_property(property_id))
with check (private.can_manage_property(property_id));

drop policy if exists property_management_arrangements_select_access on public.property_management_arrangements;
create policy property_management_arrangements_select_access
on public.property_management_arrangements for select to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager','accountant')
  or exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = private.current_bower_user_id()
  )
);

drop policy if exists property_management_arrangements_manage_access on public.property_management_arrangements;
create policy property_management_arrangements_manage_access
on public.property_management_arrangements for all to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  and (
    exists (
      select 1 from public.properties p
      where p.id = property_id and p.user_id = private.current_bower_user_id()
    )
    or (
      exists (
        select 1 from public.properties p
        where p.id = property_id
          and p.company_id is not null
          and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager')
      )
    )
    or private.can_access_property(property_id)
  )
)
with check (
  created_by = private.current_bower_user_id()
  and public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
);

-- Units are visible to the relevant property/agency principals, and
-- operational records inherit the same property access boundary.
drop policy if exists tenants_select_property_access on public.tenants;
create policy tenants_select_property_access
on public.tenants for select to authenticated
using (property_id is not null and public.can_access_property(property_id));

drop policy if exists tenants_manage_property_access on public.tenants;
create policy tenants_manage_property_access
on public.tenants for all to authenticated
using (property_id is not null and private.can_manage_property(property_id))
with check (property_id is not null and private.can_manage_property(property_id));

drop policy if exists rent_payments_select_property_access on public.rent_payments;
create policy rent_payments_select_property_access
on public.rent_payments for select to authenticated
using (public.can_access_property(property_id));

drop policy if exists rent_payments_manage_property_access on public.rent_payments;
create policy rent_payments_manage_property_access
on public.rent_payments for all to authenticated
using (private.can_manage_property(property_id))
with check (private.can_manage_property(property_id));

drop policy if exists maintenance_requests_select_property_access on public.maintenance_requests;
create policy maintenance_requests_select_property_access
on public.maintenance_requests for select to authenticated
using (public.can_access_property(property_id));

drop policy if exists maintenance_requests_manage_property_access on public.maintenance_requests;
create policy maintenance_requests_manage_property_access
on public.maintenance_requests for all to authenticated
using (private.can_manage_property(property_id))
with check (private.can_manage_property(property_id));

drop policy if exists damages_select_property_access on public.damages;
create policy damages_select_property_access
on public.damages for select to authenticated
using (public.can_access_property(property_id));

drop policy if exists damages_manage_property_access on public.damages;
create policy damages_manage_property_access
on public.damages for all to authenticated
using (private.can_manage_property(property_id))
with check (private.can_manage_property(property_id));

drop policy if exists documents_select_property_access on public.documents;
create policy documents_select_property_access
on public.documents for select to authenticated
using (property_id is not null and public.can_access_property(property_id));

drop policy if exists documents_manage_property_access on public.documents;
create policy documents_manage_property_access
on public.documents for all to authenticated
using (property_id is not null and private.can_manage_property(property_id))
with check (property_id is not null and private.can_manage_property(property_id));

drop policy if exists expenses_select_property_access on public.expenses;
create policy expenses_select_property_access
on public.expenses for select to authenticated
using (property_id is not null and public.can_access_property(property_id));

drop policy if exists expenses_manage_property_access on public.expenses;
create policy expenses_manage_property_access
on public.expenses for all to authenticated
using (property_id is not null and private.can_manage_property(property_id))
with check (property_id is not null and private.can_manage_property(property_id));

drop policy if exists property_management_arrangements_select_access on public.property_management_arrangements;
create policy property_management_arrangements_select_access
on public.property_management_arrangements for select to authenticated
using (
  public.is_company_member(company_id, private.current_bower_user_id())
  or exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = private.current_bower_user_id()
  )
);

drop policy if exists property_management_arrangements_insert_access on public.property_management_arrangements;
create policy property_management_arrangements_insert_access
on public.property_management_arrangements for insert to authenticated
with check (
  created_by = private.current_bower_user_id()
  and public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  and (
    exists (
      select 1 from public.properties p
      where p.id = property_id and p.user_id = private.current_bower_user_id()
    )
    or exists (
      select 1 from public.properties p
      where p.id = property_id and p.company_id is not null
        and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager')
    )
    or private.can_access_property(property_id)
  )
);

drop policy if exists property_management_arrangements_update_access on public.property_management_arrangements;
create policy property_management_arrangements_update_access
on public.property_management_arrangements for update to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  and (
    exists (select 1 from public.properties p where p.id = property_id and p.user_id = private.current_bower_user_id())
    or exists (select 1 from public.properties p where p.id = property_id and p.company_id is not null and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager'))
    or private.can_access_property(property_id)
  )
)
with check (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  and (
    exists (select 1 from public.properties p where p.id = property_id and p.user_id = private.current_bower_user_id())
    or exists (select 1 from public.properties p where p.id = property_id and p.company_id is not null and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager'))
    or private.can_access_property(property_id)
  )
);

drop policy if exists property_management_arrangements_delete_access on public.property_management_arrangements;
create policy property_management_arrangements_delete_access
on public.property_management_arrangements for delete to authenticated
using (
  public.company_role(company_id, private.current_bower_user_id()) in ('admin','manager')
  and (
    exists (select 1 from public.properties p where p.id = property_id and p.user_id = private.current_bower_user_id())
    or exists (select 1 from public.properties p where p.id = property_id and p.company_id is not null and public.company_role(p.company_id, private.current_bower_user_id()) in ('admin','manager'))
    or private.can_access_property(property_id)
  )
);

-- Property-unit records are visible only within the property or an
-- arrangement that includes that unit. Creating/deleting units requires
-- property ownership or a full-property management mandate.
drop policy if exists property_units_select_access on public.property_units;
create policy property_units_select_access
on public.property_units for select to authenticated
using (private.can_access_property_unit(property_id, id));

drop policy if exists property_units_manage_access on public.property_units;
create policy property_units_manage_access
on public.property_units for all to authenticated
using (private.can_manage_property(property_id))
with check (private.can_manage_property(property_id));

-- Prevent operational records from being reassigned to a different identity.
create or replace function public.prevent_record_owner_change()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'record_owner_is_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists tenants_owner_immutable on public.tenants;
create trigger tenants_owner_immutable before update of user_id on public.tenants for each row execute function public.prevent_record_owner_change();
drop trigger if exists rent_payments_owner_immutable on public.rent_payments;
create trigger rent_payments_owner_immutable before update of user_id on public.rent_payments for each row execute function public.prevent_record_owner_change();
drop trigger if exists maintenance_requests_owner_immutable on public.maintenance_requests;
create trigger maintenance_requests_owner_immutable before update of user_id on public.maintenance_requests for each row execute function public.prevent_record_owner_change();
drop trigger if exists damages_owner_immutable on public.damages;
create trigger damages_owner_immutable before update of user_id on public.damages for each row execute function public.prevent_record_owner_change();
drop trigger if exists expenses_owner_immutable on public.expenses;
create trigger expenses_owner_immutable before update of user_id on public.expenses for each row execute function public.prevent_record_owner_change();
drop trigger if exists documents_owner_immutable on public.documents;
create trigger documents_owner_immutable before update of user_id on public.documents for each row execute function public.prevent_record_owner_change();

-- Tenant/lease data is visible to owners and agencies with leasing or
-- tenant-relations scope; rent and maintenance data each have their own scope.
drop policy if exists tenants_select_company on public.tenants;
drop policy if exists tenants_select_property_access on public.tenants;
create policy tenants_select_property_service
on public.tenants for select to authenticated
using (property_id is not null and private.can_access_property_service(property_id, unit_id, array['leasing','tenant_relations','rent_collection']::text[]));

drop policy if exists tenants_manage_property_access on public.tenants;
create policy tenants_insert_property_service
on public.tenants for insert to authenticated
with check (user_id = private.current_bower_user_id() and property_id is not null and private.can_manage_property_service(property_id, unit_id, array['leasing','tenant_relations']::text[]));
create policy tenants_update_property_service
on public.tenants for update to authenticated
using (property_id is not null and private.can_manage_property_service(property_id, unit_id, array['leasing','tenant_relations']::text[]))
with check (property_id is not null and private.can_manage_property_service(property_id, unit_id, array['leasing','tenant_relations']::text[]));
create policy tenants_delete_property_service
on public.tenants for delete to authenticated
using (property_id is not null and private.can_manage_property_service(property_id, unit_id, array['leasing','tenant_relations']::text[]));

drop policy if exists rent_payments_select_property_access on public.rent_payments;
create policy rent_payments_select_property_service
on public.rent_payments for select to authenticated
using (private.can_access_property_service(property_id, unit_id, array['rent_collection','accounting']::text[]));

drop policy if exists rent_payments_manage_property_access on public.rent_payments;
create policy rent_payments_insert_property_service
on public.rent_payments for insert to authenticated
with check (user_id = private.current_bower_user_id() and private.can_manage_property_service(property_id, unit_id, array['rent_collection','accounting']::text[]));
create policy rent_payments_update_property_service
on public.rent_payments for update to authenticated
using (private.can_manage_property_service(property_id, unit_id, array['rent_collection','accounting']::text[]))
with check (private.can_manage_property_service(property_id, unit_id, array['rent_collection','accounting']::text[]));
create policy rent_payments_delete_property_service
on public.rent_payments for delete to authenticated
using (private.can_manage_property_service(property_id, unit_id, array['rent_collection','accounting']::text[]));

drop policy if exists maintenance_requests_select_company on public.maintenance_requests;
drop policy if exists maintenance_requests_select_property_access on public.maintenance_requests;
create policy maintenance_requests_select_property_service
on public.maintenance_requests for select to authenticated
using (private.can_access_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));

drop policy if exists maintenance_requests_manage_property_access on public.maintenance_requests;
create policy maintenance_requests_insert_property_service
on public.maintenance_requests for insert to authenticated
with check (user_id = private.current_bower_user_id() and private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));
create policy maintenance_requests_update_property_service
on public.maintenance_requests for update to authenticated
using (private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]))
with check (private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));
create policy maintenance_requests_delete_property_service
on public.maintenance_requests for delete to authenticated
using (private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));

drop policy if exists damages_select_property_access on public.damages;
create policy damages_select_property_service
on public.damages for select to authenticated
using (private.can_access_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));

drop policy if exists damages_manage_property_access on public.damages;
create policy damages_insert_property_service
on public.damages for insert to authenticated
with check (user_id = private.current_bower_user_id() and private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));
create policy damages_update_property_service
on public.damages for update to authenticated
using (private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]))
with check (private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));
create policy damages_delete_property_service
on public.damages for delete to authenticated
using (private.can_manage_property_service(property_id, unit_id, array['maintenance','inspections']::text[]));

drop policy if exists expenses_select_property_access on public.expenses;
create policy expenses_select_property_service
on public.expenses for select to authenticated
using (property_id is not null and private.can_access_property_service(property_id, unit_id, array['accounting']::text[]));

drop policy if exists expenses_manage_property_access on public.expenses;
create policy expenses_insert_property_service
on public.expenses for insert to authenticated
with check (user_id = private.current_bower_user_id() and property_id is not null and private.can_manage_property_service(property_id, unit_id, array['accounting']::text[]));
create policy expenses_update_property_service
on public.expenses for update to authenticated
using (property_id is not null and private.can_manage_property_service(property_id, unit_id, array['accounting']::text[]))
with check (property_id is not null and private.can_manage_property_service(property_id, unit_id, array['accounting']::text[]));
create policy expenses_delete_property_service
on public.expenses for delete to authenticated
using (property_id is not null and private.can_manage_property_service(property_id, unit_id, array['accounting']::text[]));

-- Documents keep their existing owner-folder storage boundary. Unit linkage
-- is metadata only until shared-document storage authorisation is designed.
grant select, insert, update, delete on public.property_units to authenticated;
grant select, insert, update, delete on public.property_management_arrangements to authenticated;

-- Unit occupancy is derived from active tenant assignments. Manual
-- maintenance/inactive states are preserved and cannot be overwritten by
-- tenant events.
create or replace function public.guard_property_unit_status()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $unit_status$
begin
  if new.status in ('vacant','inactive') and exists (
    select 1 from public.tenants t
    where t.unit_id = old.id and t.status = 'active'
  ) then
    raise exception 'unit_has_active_tenants_and_cannot_be_vacated_or_retired' using errcode = '23514';
  end if;
  return new;
end;
$unit_status$;

create or replace function public.refresh_property_unit_occupancy()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $unit_occupancy$
declare
  v_old_unit_id uuid;
  v_new_unit_id uuid;
begin
  if tg_op in ('UPDATE','DELETE') then v_old_unit_id := old.unit_id; end if;
  if tg_op in ('INSERT','UPDATE') then v_new_unit_id := new.unit_id; end if;

  if v_old_unit_id is not null then
    update public.property_units u
       set status = case
         when exists (select 1 from public.tenants t where t.unit_id = u.id and t.status = 'active') then 'occupied'
         when u.status = 'occupied' then 'vacant'
         else u.status
       end,
       updated_at = now()
     where u.id = v_old_unit_id and u.status in ('vacant','occupied');
  end if;

  if v_new_unit_id is not null and v_new_unit_id is distinct from v_old_unit_id then
    update public.property_units u
       set status = case
         when exists (select 1 from public.tenants t where t.unit_id = u.id and t.status = 'active') then 'occupied'
         when u.status = 'occupied' then 'vacant'
         else u.status
       end,
       updated_at = now()
     where u.id = v_new_unit_id and u.status in ('vacant','occupied');
  end if;

  return null;
end;
$unit_occupancy$;

revoke all on function public.guard_property_unit_status() from public, anon, authenticated;
revoke all on function public.refresh_property_unit_occupancy() from public, anon, authenticated;

drop trigger if exists property_unit_status_guard on public.property_units;
create trigger property_unit_status_guard
before update of status on public.property_units
for each row execute function public.guard_property_unit_status();

drop trigger if exists tenants_refresh_unit_occupancy on public.tenants;
create trigger tenants_refresh_unit_occupancy
after insert or update of unit_id, status or delete on public.tenants
for each row execute function public.refresh_property_unit_occupancy();

notify pgrst, 'reload schema';
