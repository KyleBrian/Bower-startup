create or replace function public.assign_management_arrangement_to_record()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_services text[];
  v_primary_company_id uuid;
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

  if v_arrangement.id is null and v_assigned_member_id is not null then
    select p.company_id into v_primary_company_id
      from public.properties p where p.id = new.property_id;
    if v_primary_company_id is null or not exists (
      select 1 from public.team_members m
      where m.id = v_assigned_member_id and m.company_id = v_primary_company_id
        and m.status = 'active' and m.accepted_at is not null
    ) then
      raise exception 'assigned_member_must_be_active_member_of_property_company' using errcode = '23503';
    end if;
  end if;

  if v_arrangement.id is not null then
    new.management_arrangement_id := v_arrangement.id;
    if tg_table_name in ('tenants','maintenance_requests') then
      if v_assigned_member_id is not null and not exists (
        select 1 from public.team_members m
        where m.id = v_assigned_member_id and m.company_id = v_arrangement.company_id
          and m.status = 'active' and m.accepted_at is not null
      ) then
        raise exception 'assigned_member_must_belong_to_management_agency' using errcode = '23503';
      end if;
      if v_assigned_member_id is null then
        v_assigned_member_id := v_arrangement.assigned_member_id;
      end if;
      new := jsonb_populate_record(new, jsonb_build_object(
        'company_id', v_arrangement.company_id,
        'assigned_member_id', v_assigned_member_id
      ));
    end if;
  end if;

  return new;
end;
$function$;

notify pgrst, 'reload schema';
