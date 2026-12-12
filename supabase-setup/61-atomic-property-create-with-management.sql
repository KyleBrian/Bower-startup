-- Create the property and all legal/management relationships in one
-- PostgreSQL transaction. A failure in any relationship write rolls back
-- the property insert as well.

CREATE OR REPLACE FUNCTION public.create_property_with_management(
  p_property jsonb,
  p_company_id uuid,
  p_landlord_id uuid,
  p_managing_agent_id uuid,
  p_assigned_member_id uuid,
  p_relationships jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $function$
DECLARE
  v_actor uuid := private.current_bower_user_id();
  v_input public.properties%rowtype;
  v_property public.properties%rowtype;
  v_management jsonb;
  v_invalid_key text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '28000';
  END IF;
  IF jsonb_typeof(p_property) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'property_must_be_an_object' USING ERRCODE = '22023';
  END IF;
  IF p_relationships IS NOT NULL AND jsonb_typeof(p_relationships) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'property_relationships_must_be_an_array' USING ERRCODE = '22023';
  END IF;

  SELECT key INTO v_invalid_key
  FROM jsonb_object_keys(p_property) AS key
  WHERE key NOT IN (
    'name','address','city','county','type','status','description',
    'rent_amount','deposit_amount','bedrooms','bathrooms','size_sqft','amenities'
  )
  LIMIT 1;
  IF v_invalid_key IS NOT NULL THEN
    RAISE EXCEPTION 'property_field_not_creatable: %', v_invalid_key USING ERRCODE = '22023';
  END IF;

  v_input := jsonb_populate_record(NULL::public.properties, p_property);

  IF nullif(btrim(v_input.name), '') IS NULL THEN
    RAISE EXCEPTION 'name_required' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(v_input.address), '') IS NULL THEN
    RAISE EXCEPTION 'address_required' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(v_input.city), '') IS NULL THEN
    RAISE EXCEPTION 'city_required' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(v_input.county), '') IS NULL THEN
    RAISE EXCEPTION 'county_required' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(v_input.type), '') IS NULL THEN
    RAISE EXCEPTION 'type_required' USING ERRCODE = '22023';
  END IF;
  IF v_input.rent_amount IS NULL OR v_input.rent_amount < 0 THEN
    RAISE EXCEPTION 'valid_rent_amount_required' USING ERRCODE = '22023';
  END IF;
  IF v_input.bedrooms IS NOT NULL AND v_input.bedrooms < 0 THEN
    RAISE EXCEPTION 'bedrooms_cannot_be_negative' USING ERRCODE = '22023';
  END IF;
  IF v_input.bathrooms IS NOT NULL AND v_input.bathrooms < 0 THEN
    RAISE EXCEPTION 'bathrooms_cannot_be_negative' USING ERRCODE = '22023';
  END IF;
  IF v_input.size_sqft IS NOT NULL AND v_input.size_sqft < 0 THEN
    RAISE EXCEPTION 'size_cannot_be_negative' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.properties (
    user_id, name, address, city, county, type, status, description,
    rent_amount, deposit_amount, bedrooms, bathrooms, size_sqft, amenities
  ) VALUES (
    v_actor,
    btrim(v_input.name),
    btrim(v_input.address),
    btrim(v_input.city),
    btrim(v_input.county),
    btrim(v_input.type),
    coalesce(v_input.status, 'available'),
    nullif(btrim(v_input.description), ''),
    v_input.rent_amount,
    v_input.deposit_amount,
    v_input.bedrooms,
    v_input.bathrooms,
    v_input.size_sqft,
    coalesce(v_input.amenities, '{}'::text[])
  )
  RETURNING * INTO v_property;

  v_management := public.save_property_management(
    v_property.id,
    p_company_id,
    p_landlord_id,
    p_managing_agent_id,
    p_assigned_member_id,
    coalesce(p_relationships, '[]'::jsonb)
  );

  SELECT * INTO v_property
  FROM public.properties
  WHERE id = v_property.id;

  RETURN jsonb_build_object(
    'property', to_jsonb(v_property),
    'management', v_management
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_property_with_management(jsonb,uuid,uuid,uuid,uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_property_with_management(jsonb,uuid,uuid,uuid,uuid,jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
