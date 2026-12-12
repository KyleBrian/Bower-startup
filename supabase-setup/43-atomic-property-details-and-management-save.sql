-- 43-atomic-property-details-and-management-save.sql
-- A single authenticated RPC commits editable property fields, ownership
-- parties, agency linkage, and staff assignments together.

create or replace function public.update_property_with_management(
  p_property_id uuid,
  p_property_patch jsonb,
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
  v_updated public.properties%rowtype;
  v_management jsonb;
  v_invalid_key text;
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if jsonb_typeof(p_property_patch) <> 'object' then
    raise exception 'property_patch_must_be_an_object' using errcode = '22023';
  end if;

  select * into v_property
    from public.properties p
   where p.id = p_property_id
   for update;
  if not found then raise exception 'property_not_found' using errcode = 'P0002'; end if;

  if not (
    v_property.user_id = v_actor
    or (
      v_property.company_id is not null
      and public.company_role(v_property.company_id, v_actor) in ('admin','manager')
    )
  ) then
    raise exception 'property_update_forbidden' using errcode = '42501';
  end if;

  select key into v_invalid_key
    from jsonb_object_keys(p_property_patch) as key
   where key not in (
     'name','address','city','county','type','bedrooms','bathrooms',
     'size_sqft','rent_amount','monthly_rent','deposit_amount',
     'status','description','amenities'
   )
   limit 1;
  if v_invalid_key is not null then
    raise exception 'property_field_not_editable: %', v_invalid_key using errcode = '22023';
  end if;

  v_updated := jsonb_populate_record(v_property, p_property_patch);

  update public.properties
     set name = v_updated.name,
         address = v_updated.address,
         city = v_updated.city,
         county = v_updated.county,
         type = v_updated.type,
         bedrooms = v_updated.bedrooms,
         bathrooms = v_updated.bathrooms,
         size_sqft = v_updated.size_sqft,
         rent_amount = v_updated.rent_amount,
         monthly_rent = v_updated.monthly_rent,
         deposit_amount = v_updated.deposit_amount,
         status = v_updated.status,
         description = v_updated.description,
         amenities = v_updated.amenities,
         latitude = case when (v_updated.address, v_updated.city, v_updated.county) is distinct from (v_property.address, v_property.city, v_property.county) then null else v_property.latitude end,
         longitude = case when (v_updated.address, v_updated.city, v_updated.county) is distinct from (v_property.address, v_property.city, v_property.county) then null else v_property.longitude end,
         geocoded_at = case when (v_updated.address, v_updated.city, v_updated.county) is distinct from (v_property.address, v_property.city, v_property.county) then null else v_property.geocoded_at end,
         updated_at = now()
   where id = p_property_id;

  v_management := public.save_property_management(
    p_property_id, p_company_id, p_landlord_id,
    p_managing_agent_id, p_assigned_member_id, p_relationships
  );

  select * into v_updated from public.properties where id = p_property_id;

  return jsonb_build_object(
    'property', to_jsonb(v_updated),
    'management', v_management
  );
end;
$$;

revoke all on function public.update_property_with_management(uuid,jsonb,uuid,uuid,uuid,uuid,jsonb) from public, anon;
grant execute on function public.update_property_with_management(uuid,jsonb,uuid,uuid,uuid,uuid,jsonb) to authenticated;

notify pgrst, 'reload schema';
