import { withAuth, successResponse, errorResponse, pickFields, blankToNull, toNumberOrNull, HttpError, dbError } from "@/lib/api"

const PROPERTY_FIELDS = [
  "name",
  "address",
  "city",
  "county",
  "type",
  "property_type",
  "bedrooms",
  "bathrooms",
  "size_sqft",
  "square_feet",
  "rent_amount",
  "monthly_rent",
  "deposit_amount",
  "status",
  "description",
  "amenities",
] as const

export const GET = withAuth(async (_req, { supabase }, params) => {
  const { data, error } = await supabase
    .from("properties")
    .select("*")
    .eq("id", params.id)
    .single()

  if (error) return errorResponse("Property not found", 404)
  const { data: relationships, error: relationshipError } = await supabase
    .from("property_party_roles")
    .select("id, contact_id, role, ownership_percentage, management_scope, is_primary, contact:contacts(id, name, email, phone, party_type, company)")
    .eq("property_id", params.id)
    .order("created_at", { ascending: true })
  if (relationshipError) return dbError("app/api/properties/[id]/route.ts:relationships", relationshipError, 500)
  return successResponse({ ...data, ownership_relationships: relationships ?? [] })
})

export const PUT = withAuth(async (req, { supabase }, params) => {
  const body = await req.json().catch(() => null)
  const fields = pickFields<Record<string, any>>(body, PROPERTY_FIELDS)
  const managementKeys = ["ownership_relationships", "company_id", "landlord_id", "managing_agent_id", "assigned_member_id"]
  const managementRequested = managementKeys.some((key) => Object.prototype.hasOwnProperty.call(body, key))

  if (Object.keys(fields).length === 0 && !managementRequested) {
    throw new HttpError("No fields to update", 400)
  }

  const { data: current, error: currentError } = await supabase
    .from("properties")
    .select("id, company_id, landlord_id, managing_agent_id, assigned_member_id")
    .eq("id", params.id)
    .single()
  if (currentError || !current) return errorResponse("Property not found", 404)

  const update: Record<string, any> = {}
  for (const key of ["name", "address", "city", "county", "bedrooms", "bathrooms", "status", "description", "amenities"]) {
    if (fields[key] !== undefined) update[key] = fields[key]
  }
  if (fields.type !== undefined) update.type = blankToNull(fields.type)
  if (fields.property_type !== undefined && fields.type === undefined) update.type = blankToNull(fields.property_type)
  if (fields.rent_amount !== undefined) update.rent_amount = toNumberOrNull(fields.rent_amount)
  if (fields.monthly_rent !== undefined && fields.rent_amount === undefined) update.rent_amount = toNumberOrNull(fields.monthly_rent)
  if (fields.deposit_amount !== undefined) update.deposit_amount = toNumberOrNull(fields.deposit_amount)
  if (fields.bedrooms !== undefined) update.bedrooms = toNumberOrNull(fields.bedrooms)
  if (fields.bathrooms !== undefined) update.bathrooms = toNumberOrNull(fields.bathrooms)
  if (fields.size_sqft !== undefined) update.size_sqft = toNumberOrNull(fields.size_sqft)
  if (fields.square_feet !== undefined && fields.size_sqft === undefined) update.size_sqft = toNumberOrNull(fields.square_feet)
  if (fields.description !== undefined) update.description = blankToNull(fields.description)
  if (fields.amenities !== undefined && !Array.isArray(fields.amenities)) update.amenities = []

  if (managementRequested) {
    let relationships = body.ownership_relationships
    if (!Array.isArray(relationships)) {
      const { data: existing, error: existingError } = await supabase
        .from("property_party_roles")
        .select("contact_id, role, ownership_percentage, management_scope, is_primary")
        .eq("property_id", params.id)
        .order("created_at", { ascending: true })
      if (existingError) return dbError("app/api/properties/[id]/route.ts:load_relationships", existingError, 500)
      relationships = (existing ?? []).map((item: any) => ({ ...item }))
    }

    const { data: result, error: managementError } = await supabase.rpc("update_property_with_management", {
      p_property_id: params.id,
      p_property_patch: update,
      p_company_id: Object.prototype.hasOwnProperty.call(body, "company_id") ? blankToNull(body.company_id) : current.company_id,
      p_landlord_id: Object.prototype.hasOwnProperty.call(body, "landlord_id") ? blankToNull(body.landlord_id) : current.landlord_id,
      p_managing_agent_id: Object.prototype.hasOwnProperty.call(body, "managing_agent_id") ? blankToNull(body.managing_agent_id) : current.managing_agent_id,
      p_assigned_member_id: Object.prototype.hasOwnProperty.call(body, "assigned_member_id") ? blankToNull(body.assigned_member_id) : current.assigned_member_id,
      p_relationships: relationships,
    })
    if (managementError) return dbError("app/api/properties/[id]/route.ts:update_property_with_management", managementError, 400)
    return successResponse(result)
  }

  if (Object.keys(update).length === 0) throw new HttpError("No editable property fields were supplied", 400)
  update.updated_at = new Date().toISOString()
  if (["address", "city", "county"].some((field) => fields[field] !== undefined)) {
    update.latitude = null
    update.longitude = null
    update.geocoded_at = null
  }

  const { data, error } = await supabase
    .from("properties")
    .update(update)
    .eq("id", params.id)
    .select()
    .single()

  if (error) return dbError("app/api/properties/[id]/route.ts", error, 500)
  if (!data) return errorResponse("Property not found", 404)
  return successResponse(data)
})

export const DELETE = withAuth(async (_req, { supabase }, params) => {
  const { error, count } = await supabase
    .from("properties")
    .delete({ count: "exact" })
    .eq("id", params.id)

  if (error) return dbError("app/api/properties/[id]/route.ts", error, 500)
  if (!count) return errorResponse("Property not found", 404)
  return successResponse({ success: true })
})
