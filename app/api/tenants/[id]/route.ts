import { withAuth, successResponse, errorResponse, pickFields, blankToNull, toNumberOrNull, HttpError, dbError } from "@/lib/api"

const TENANT_FIELDS = [
  "full_name", "first_name", "last_name", "email", "phone", "national_id", "id_number",
  "property_id", "unit_id", "emergency_contact_name", "emergency_contact_phone",
  "emergency_contact_email", "lease_start_date", "lease_end_date", "monthly_rent",
  "deposit_amount", "deposit_paid", "status", "notes",
] as const

export const GET = withAuth(async (_req, { supabase }, params) => {
  const { data, error } = await supabase
    .from("tenants")
    .select("*, properties(name, address), property_units(unit_code, name)")
    .eq("id", params.id)
    .single()

  if (error) return errorResponse("Tenant not found", 404)
  return successResponse(data)
})

export const PUT = withAuth(async (req, { supabase }, params) => {
  const body = await req.json().catch(() => null)
  const fields = pickFields<Record<string, any>>(body, TENANT_FIELDS)
  if (Object.keys(fields).length === 0) throw new HttpError("No fields to update", 400)

  const update: Record<string, any> = { updated_at: new Date().toISOString() }

  if (fields.first_name !== undefined) update.first_name = blankToNull(fields.first_name)
  if (fields.last_name !== undefined) update.last_name = blankToNull(fields.last_name)
  if (fields.full_name !== undefined || fields.first_name !== undefined || fields.last_name !== undefined) {
    const { data: currentName, error: currentNameError } = await supabase
      .from("tenants").select("first_name,last_name,full_name").eq("id", params.id).maybeSingle()
    if (currentNameError || !currentName) throw new HttpError("Tenant not found", 404)
    const provided = blankToNull(fields.full_name) as string | null
    const first = fields.first_name !== undefined ? blankToNull(fields.first_name) : currentName.first_name
    const last = fields.last_name !== undefined ? blankToNull(fields.last_name) : currentName.last_name
    const merged = provided || [first, last].filter(Boolean).join(" ") || currentName.full_name
    if (!merged) throw new HttpError("Tenant name cannot be empty", 400)
    update.full_name = merged
  }
  if (fields.email !== undefined) update.email = blankToNull(fields.email)
  if (fields.phone !== undefined) update.phone = String(fields.phone || "").trim()
  if (fields.national_id !== undefined || fields.id_number !== undefined) {
    update.national_id = blankToNull(fields.national_id) || blankToNull(fields.id_number)
  }
  if (fields.property_id !== undefined) {
    const propertyId = blankToNull(fields.property_id) as string | null
    update.property_id = propertyId
    if (!propertyId) {
      update.company_id = null
      update.unit_id = null
      update.assigned_member_id = null
      update.management_arrangement_id = null
    } else {
      const { data: property, error: propertyError } = await supabase
        .from("properties").select("id, company_id").eq("id", propertyId).maybeSingle()
      if (propertyError || !property) throw new HttpError("The selected property is not available in this workspace", 404)
      update.company_id = property.company_id
      update.unit_id = fields.unit_id === undefined ? null : blankToNull(fields.unit_id)
      update.assigned_member_id = null
      update.management_arrangement_id = null
    }
  } else if (fields.unit_id !== undefined) {
    update.unit_id = blankToNull(fields.unit_id)
    update.assigned_member_id = null
    update.management_arrangement_id = null
  }
  if (fields.emergency_contact_name !== undefined) update.emergency_contact_name = blankToNull(fields.emergency_contact_name)
  if (fields.emergency_contact_phone !== undefined) update.emergency_contact_phone = blankToNull(fields.emergency_contact_phone)
  if (fields.emergency_contact_email !== undefined) update.emergency_contact_email = blankToNull(fields.emergency_contact_email)
  if (fields.lease_start_date !== undefined) update.lease_start_date = blankToNull(fields.lease_start_date)
  if (fields.lease_end_date !== undefined) update.lease_end_date = blankToNull(fields.lease_end_date)
  if (fields.monthly_rent !== undefined) update.monthly_rent = toNumberOrNull(fields.monthly_rent)
  if (fields.deposit_amount !== undefined || fields.deposit_paid !== undefined) {
    update.deposit_amount = toNumberOrNull(fields.deposit_amount) ?? toNumberOrNull(fields.deposit_paid)
  }
  if (fields.status !== undefined) update.status = fields.status
  if (fields.notes !== undefined) update.notes = blankToNull(fields.notes)

  const { data, error } = await supabase
    .from("tenants")
    .update(update)
    .eq("id", params.id)
    .select("*, properties(name, address), property_units(unit_code, name)")
    .single()

  if (error) return dbError("tenants/[id]", error, 400)
  if (!data) return errorResponse("Tenant not found", 404)
  return successResponse(data)
})

export const DELETE = withAuth(async (_req, { supabase }, params) => {
  const { error, count } = await supabase
    .from("tenants")
    .delete({ count: "exact" })
    .eq("id", params.id)

  if (error) return dbError("tenants/[id]", error, 400)
  if (!count) return errorResponse("Tenant not found", 404)
  return successResponse({ success: true })
})
