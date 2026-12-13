import { withAuth, dbError, successResponse, pickFields, HttpError, blankToNull, toNumberOrNull } from "@/lib/api"

const UNIT_FIELDS = [
  "unit_code", "name", "unit_type", "floor_label", "bedrooms", "bathrooms",
  "area_sqft", "rent_amount", "deposit_amount", "status", "amenities", "notes",
] as const

function parseUnitNumber(value: unknown, label: string, integer = false) {
  const number = toNumberOrNull(value)
  if (number !== null && (number < 0 || (integer && !Number.isInteger(number)))) throw new HttpError(`${label} must be ${integer ? "a non-negative whole number" : "a non-negative number"}`, 400)
  return number
}

function buildUnit(fields: Record<string, any>) {
  const unitCode = String(fields.unit_code ?? "").trim()
  if (!unitCode || unitCode.length > 80) throw new HttpError("A unit code between 1 and 80 characters is required", 400)
  const unitType = fields.unit_type || "residential"
  const status = fields.status || "vacant"
  if (!["residential", "commercial", "office", "retail", "industrial", "parking", "storage", "other"].includes(unitType)) {
    throw new HttpError("Invalid unit type", 400)
  }
  if (!["vacant", "occupied", "maintenance", "inactive"].includes(status)) {
    throw new HttpError("Invalid unit status", 400)
  }

  return {
    unit_code: unitCode,
    name: blankToNull(fields.name),
    unit_type: unitType,
    floor_label: blankToNull(fields.floor_label),
    bedrooms: parseUnitNumber(fields.bedrooms, "Bedrooms", true),
    bathrooms: parseUnitNumber(fields.bathrooms, "Bathrooms"),
    area_sqft: parseUnitNumber(fields.area_sqft, "Area"),
    rent_amount: parseUnitNumber(fields.rent_amount, "Rent"),
    deposit_amount: parseUnitNumber(fields.deposit_amount, "Deposit"),
    status,
    amenities: Array.isArray(fields.amenities) ? fields.amenities.filter((item: unknown): item is string => typeof item === "string") : [],
    notes: blankToNull(fields.notes),
  }
}

export const GET = withAuth(async (_req, { supabase }, params) => {
  const { data, error } = await supabase
    .from("property_units")
    .select("*")
    .eq("property_id", params.id)
    .order("unit_code", { ascending: true })
  if (error) return dbError("app/api/properties/[id]/units/route.ts", error, 500)
  return successResponse(data ?? [])
})

export const POST = withAuth(async (req, { supabase, userId }, params) => {
  const body = await req.json()
  const fields = pickFields<Record<string, any>>(body, UNIT_FIELDS)
  const unit = buildUnit(fields)
  const { data, error } = await supabase
    .from("property_units")
    .insert([{ ...unit, property_id: params.id, created_by: userId }])
    .select()
    .single()

  if (error?.code === "23505") throw new HttpError("A unit with this code already exists for the property", 409)
  if (error) return dbError("app/api/properties/[id]/units/route.ts", error, 400)
  return successResponse(data, 201)
})
