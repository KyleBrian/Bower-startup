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
