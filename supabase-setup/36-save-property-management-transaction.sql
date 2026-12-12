-- 36-save-property-management-transaction.sql
-- Validate and persist company/landlord/team assignments and legal-party
-- relationships in one database transaction.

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
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '28000';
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
      and public.company_role(v_property.company_id, v_actor) in ('admin','manager')
    )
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
    where l.id = p_landlord_id
      and l.company_id = p_company_id
      and l.status = 'active'
  ) then
    raise exception 'landlord_must_belong_to_selected_company' using errcode = '23503';
  end if;

  if p_managing_agent_id is not null and not exists (
    select 1 from public.team_members m
    where m.id = p_managing_agent_id
      and m.company_id = p_company_id
      and m.status = 'active'
      and m.accepted_at is not null
  ) then
    raise exception 'managing_agent_must_be_an_active_company_member' using errcode = '23503';
  end if;

  if p_assigned_member_id is not null and not exists (
    select 1 from public.team_members m
    where m.id = p_assigned_member_id
      and m.company_id = p_company_id
      and m.status = 'active'
      and m.accepted_at is not null
  ) then
    raise exception 'assigned_member_must_be_an_active_company_member' using errcode = '23503';
  end if;

  update public.properties
     set company_id = p_company_id,
         landlord_id = p_landlord_id,
         managing_agent_id = p_managing_agent_id,
         assigned_member_id = p_assigned_member_id,
         updated_at = now()
   where id = p_property_id;

  v_result := public.replace_property_party_roles(p_property_id, coalesce(p_relationships, '[]'::jsonb));

  return v_result || jsonb_build_object(
    'company_id', p_company_id,
    'landlord_id', p_landlord_id,
    'managing_agent_id', p_managing_agent_id,
    'assigned_member_id', p_assigned_member_id
  );
end;
$$;

revoke all on function public.save_property_management(uuid,uuid,uuid,uuid,uuid,jsonb) from public, anon;
grant execute on function public.save_property_management(uuid,uuid,uuid,uuid,uuid,jsonb) to authenticated;

notify pgrst, 'reload schema';
