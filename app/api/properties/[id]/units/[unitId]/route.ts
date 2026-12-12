import { withAuth, dbError, successResponse, HttpError, pickFields, blankToNull, toNumberOrNull } from "@/lib/api"

function parseUnitNumber(value: unknown, label: string, integer = false) {
  const number = toNumberOrNull(value)
  if (number !== null && (number < 0 || (integer && !Number.isInteger(number)))) throw new HttpError(`${label} must be ${integer ? "a non-negative whole number" : "a non-negative number"}`, 400)
  return number
}

const UNIT_FIELDS = [
  "unit_code", "name", "unit_type", "floor_label", "bedrooms", "bathrooms",
  "area_sqft", "rent_amount", "deposit_amount", "status", "amenities", "notes",
] as const

export const PUT = withAuth(async (req, { supabase }, params) => {
  const body = await req.json()
  const fields = pickFields<Record<string, any>>(body, UNIT_FIELDS)
  const update: Record<string, any> = {}

  if (fields.unit_code !== undefined) {
    const value = String(fields.unit_code).trim()
    if (!value || value.length > 80) throw new HttpError("A unit code between 1 and 80 characters is required", 400)
    update.unit_code = value
  }
  if (fields.name !== undefined) update.name = blankToNull(fields.name)
  if (fields.unit_type !== undefined) {
    if (!["residential", "commercial", "office", "retail", "industrial", "parking", "storage", "other"].includes(fields.unit_type)) throw new HttpError("Invalid unit type", 400)
    update.unit_type = fields.unit_type
  }
  if (fields.floor_label !== undefined) update.floor_label = blankToNull(fields.floor_label)
  if (fields.bedrooms !== undefined) update.bedrooms = parseUnitNumber(fields.bedrooms, "Bedrooms", true)
  if (fields.bathrooms !== undefined) update.bathrooms = parseUnitNumber(fields.bathrooms, "Bathrooms")
  if (fields.area_sqft !== undefined) update.area_sqft = parseUnitNumber(fields.area_sqft, "Area")
  if (fields.rent_amount !== undefined) update.rent_amount = parseUnitNumber(fields.rent_amount, "Rent")
  if (fields.deposit_amount !== undefined) update.deposit_amount = parseUnitNumber(fields.deposit_amount, "Deposit")
  if (fields.status !== undefined) {
    if (!["vacant", "occupied", "maintenance", "inactive"].includes(fields.status)) throw new HttpError("Invalid unit status", 400)
    update.status = fields.status
  }
  if (fields.amenities !== undefined) update.amenities = Array.isArray(fields.amenities) ? fields.amenities.filter((item: unknown): item is string => typeof item === "string") : []
  if (fields.notes !== undefined) update.notes = blankToNull(fields.notes)
  if (!Object.keys(update).length) throw new HttpError("No unit fields were supplied", 400)
  update.updated_at = new Date().toISOString()

  const { data, error } = await supabase
    .from("property_units")
    .update(update)
    .eq("id", params.unitId)
    .eq("property_id", params.id)
    .select()
    .single()

  if (error?.code === "23505") throw new HttpError("A unit with this code already exists for the property", 409)
  if (error) return dbError("app/api/properties/[id]/units/[unitId]/route.ts", error, 400)
  if (!data) throw new HttpError("Unit not found", 404)
  return successResponse(data)
})

export const DELETE = withAuth(async (_req, { supabase }, params) => {
  const { data, error } = await supabase
    .from("property_units")
    .delete()
    .eq("id", params.unitId)
    .eq("property_id", params.id)
    .select("id")
    .maybeSingle()

  if (error?.code === "23503") throw new HttpError("This unit is referenced by historical or active records. Retire it instead of deleting it.", 409)
  if (error) return dbError("app/api/properties/[id]/units/[unitId]/route.ts", error, 400)
  if (!data) throw new HttpError("Unit not found", 404)
  return successResponse({ deleted: true })
})
