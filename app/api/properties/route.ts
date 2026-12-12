import { withAuth, successResponse, pickFields, blankToNull, toNumberOrNull, HttpError, isMissingTableError, dbError } from "@/lib/api"
import type { NextRequest } from "next/server"
import { listCompanyContexts } from "@/lib/company/auth"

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
  "primary_party_role",
  "primary_party_name",
  "primary_party_email",
  "primary_party_phone",
  "ownership_relationships",
  "company_id",
  "landlord_id",
  "managing_agent_id",
  "assigned_member_id",
] as const

export const GET = withAuth(async (req: NextRequest, { supabase, userId }) => {
  const { searchParams } = new URL(req.url)
  const contexts = await listCompanyContexts(supabase, userId)
  const companyIds = contexts.map(({ company }) => company.id)
  const status = searchParams.get("status")
  const type = searchParams.get("type")

  let query = supabase
    .from("properties")
    .select("*")
    .order("created_at", { ascending: false })
  if (companyIds.length) query = query.or(`user_id.eq.${userId},company_id.in.(${companyIds.join(",")})`)
  else query = query.eq("user_id", userId)

  if (status) query = query.eq("status", status)
  if (type) query = query.eq("type", type)

  const { data, error } = await query
  if (error) {
    if (isMissingTableError(error)) return successResponse([])
    return dbError("app/api/properties/route.ts", error, 500)
  }
  return successResponse(data || [])
})

export const POST = withAuth(async (req: NextRequest, { supabase, userId }) => {
  const body = await req.json().catch(() => null)
  const fields = pickFields<Record<string, any>>(body, PROPERTY_FIELDS)

  if (!fields.name) throw new HttpError("name is required", 400)
  if (!fields.address) throw new HttpError("address is required", 400)
  if (!fields.city) throw new HttpError("city is required", 400)
  if (!fields.county) throw new HttpError("county is required", 400)

  const type = blankToNull(fields.type) || blankToNull(fields.property_type)
  if (!type) throw new HttpError("type is required", 400)

  const rent = toNumberOrNull(fields.rent_amount) ?? toNumberOrNull(fields.monthly_rent)
  if (rent === null) throw new HttpError("rent_amount is required", 400)

  const insert: Record<string, any> = {
    user_id: userId,
    name: fields.name,
    address: fields.address,
    city: fields.city,
    county: fields.county,
    type,
    status: blankToNull(fields.status) || "available",
    description: blankToNull(fields.description),
    rent_amount: rent,
    deposit_amount: toNumberOrNull(fields.deposit_amount),
    bedrooms: toNumberOrNull(fields.bedrooms),
    bathrooms: toNumberOrNull(fields.bathrooms),
    size_sqft: toNumberOrNull(fields.size_sqft) ?? toNumberOrNull(fields.square_feet),
    amenities: Array.isArray(fields.amenities) ? fields.amenities : [],
  }

  const { data, error } = await supabase
    .from("properties")
    .insert([insert])
    .select()
    .single()

  if (error) return dbError("app/api/properties/route.ts", error, 500)

  const legacyName = blankToNull(fields.primary_party_name) as string | null
  const legacyRole = ["owner", "manager", "agent", "agency"].includes(fields.primary_party_role)
    ? fields.primary_party_role
    : "owner"
  const relationships = Array.isArray(fields.ownership_relationships)
    ? fields.ownership_relationships
    : legacyName
      ? [{
          name: legacyName,
          role: legacyRole,
          email: fields.primary_party_email,
          phone: fields.primary_party_phone,
          ownership_percentage: legacyRole === "owner" ? 100 : null,
          is_primary: true,
        }]
      : []

  const { data: managementResult, error: managementError } = await supabase.rpc("save_property_management", {
    p_property_id: data.id,
    p_company_id: blankToNull(fields.company_id),
    p_landlord_id: blankToNull(fields.landlord_id),
    p_managing_agent_id: blankToNull(fields.managing_agent_id),
    p_assigned_member_id: blankToNull(fields.assigned_member_id),
    p_relationships: relationships,
  })

  if (managementError) {
    await supabase.from("properties").delete().eq("id", data.id).eq("user_id", userId)
    return dbError("app/api/properties/route.ts:save_property_management", managementError, 400)
  }

  return successResponse({ ...data, management: managementResult }, 201)
})
