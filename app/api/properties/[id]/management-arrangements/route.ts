import { withAuth, dbError, successResponse, pickFields, HttpError, blankToNull, toNumberOrNull } from "@/lib/api"

const SERVICES = ["leasing","rent_collection","tenant_relations","maintenance","inspections","accounting","compliance","marketing","renewals","reporting"]
const FEE_MODELS = ["percentage","fixed","hybrid","per_unit","none"]
const FREQUENCIES = ["monthly","quarterly","annually","one_off"]
const STATUSES = ["pending","active","paused","expired","terminated"]

const ARRANGEMENT_FIELDS = [
  "company_id", "unit_id", "agreement_reference", "service_scope", "fee_model",
  "fee_percentage", "fixed_fee_amount", "per_unit_fee_amount", "currency",
  "billing_frequency", "effective_from", "effective_to", "status",
  "lead_member_id", "assigned_member_id", "agreement_document_id", "notes",
] as const

function validateFeeConfiguration(feeModel: string, percentage: number | null, fixed: number | null, perUnit: number | null) {
  const normalized = {
    fee_percentage: percentage,
    fixed_fee_amount: fixed,
    per_unit_fee_amount: perUnit,
  }

  if (feeModel === "none") return { fee_percentage: null, fixed_fee_amount: null, per_unit_fee_amount: null }
  if (feeModel === "percentage") {
    if (percentage === null || percentage <= 0 || percentage > 100) throw new HttpError("Percentage fee must be greater than 0 and no more than 100", 400)
    return { ...normalized, fixed_fee_amount: null, per_unit_fee_amount: null }
  }
  if (feeModel === "fixed") {
    if (fixed === null || fixed <= 0) throw new HttpError("Fixed management fee must be greater than 0", 400)
    return { ...normalized, fee_percentage: null, per_unit_fee_amount: null }
  }
  if (feeModel === "hybrid") {
    if (percentage === null || percentage <= 0 || percentage > 100 || fixed === null || fixed <= 0) {
      throw new HttpError("Hybrid fees require a valid percentage and a fixed amount greater than 0", 400)
    }
    return { ...normalized, per_unit_fee_amount: null }
  }
  if (feeModel === "per_unit") {
    if (perUnit === null || perUnit <= 0) throw new HttpError("Per-unit management fee must be greater than 0", 400)
    return { ...normalized, fee_percentage: null, fixed_fee_amount: null }
  }
  throw new HttpError("Invalid management fee model", 400)
}

function validateAgreementDates(start: string | null, end: string | null) {
  if (!start) throw new HttpError("An agreement start date is required", 400)
  if (end && end < start) throw new HttpError("Agreement end date cannot be before its start date", 400)
}

function buildArrangement(fields: Record<string, any>, createdBy?: string) {
  const companyId = blankToNull(fields.company_id)
  if (!companyId) throw new HttpError("Select the management company for this agreement", 400)

  const serviceScope = fields.service_scope === undefined ? [] : fields.service_scope
  if (!Array.isArray(serviceScope) || serviceScope.some((service) => !SERVICES.includes(service))) {
    throw new HttpError("Choose valid management services", 400)
  }

  const feeModel = fields.fee_model || "none"
  if (!FEE_MODELS.includes(feeModel)) throw new HttpError("Invalid management fee model", 400)
  const billingFrequency = fields.billing_frequency || "monthly"
  if (!FREQUENCIES.includes(billingFrequency)) throw new HttpError("Invalid fee billing frequency", 400)
  const status = fields.status || "pending"
  if (!STATUSES.includes(status)) throw new HttpError("Invalid agreement status", 400)

  const effectiveFrom = (blankToNull(fields.effective_from) as string | null) || new Date().toISOString().slice(0, 10)
  const effectiveTo = blankToNull(fields.effective_to) as string | null
  validateAgreementDates(effectiveFrom, effectiveTo)

  const currency = String(fields.currency || "KES").toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) throw new HttpError("Currency must be a three-letter ISO currency code", 400)

  const fees = validateFeeConfiguration(
    feeModel,
    toNumberOrNull(fields.fee_percentage),
    toNumberOrNull(fields.fixed_fee_amount),
    toNumberOrNull(fields.per_unit_fee_amount),
  )

  return {
    ...(createdBy ? { created_by: createdBy } : {}),
    company_id: companyId,
    unit_id: blankToNull(fields.unit_id),
    agreement_reference: blankToNull(fields.agreement_reference),
    service_scope: [...new Set(serviceScope)],
    fee_model: feeModel,
    ...fees,
    currency,
    billing_frequency: billingFrequency,
    effective_from: effectiveFrom,
    effective_to: effectiveTo,
    status,
    lead_member_id: blankToNull(fields.lead_member_id),
    assigned_member_id: blankToNull(fields.assigned_member_id),
    agreement_document_id: blankToNull(fields.agreement_document_id),
    notes: blankToNull(fields.notes),
  }
}

export const GET = withAuth(async (_req, { supabase }, params) => {
  const { data, error } = await supabase
    .from("property_management_arrangements")
    .select("id, property_id, unit_id, company_id, agreement_reference, service_scope, fee_model, fee_percentage, fixed_fee_amount, per_unit_fee_amount, currency, billing_frequency, effective_from, effective_to, status, lead_member_id, assigned_member_id, agreement_document_id, notes, created_at, updated_at, company:companies(id,name), unit:property_units(id,unit_code,name)")
    .eq("property_id", params.id)
    .order("effective_from", { ascending: false })
  if (error) return dbError("app/api/properties/[id]/management-arrangements/route.ts", error, 500)
  return successResponse(data ?? [])
})

export const POST = withAuth(async (req, { supabase, userId }, params) => {
  const body = await req.json()
  const fields = pickFields<Record<string, any>>(body, ARRANGEMENT_FIELDS)
  const arrangement = buildArrangement(fields, userId)

  const { data, error } = await supabase
    .from("property_management_arrangements")
    .insert([{ ...arrangement, property_id: params.id }])
    .select()
    .single()

  if (error?.code === "23P01") throw new HttpError("This agency's unit/service/date scope overlaps an existing active or pending agreement. Adjust the scope or dates.", 409)
  if (error?.code === "23505") throw new HttpError("That agreement reference is already used by this company", 409)
  if (error?.code === "42501") throw new HttpError("You need company administrator or manager access and permission for this property to create an agreement.", 403)
  if (error) return dbError("app/api/properties/[id]/management-arrangements/route.ts", error, 400)
  return successResponse(data, 201)
})
