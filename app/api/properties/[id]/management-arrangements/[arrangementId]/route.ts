import { withAuth, dbError, successResponse, pickFields, HttpError, blankToNull, toNumberOrNull } from "@/lib/api"

const SERVICES = ["leasing","rent_collection","tenant_relations","maintenance","inspections","accounting","compliance","marketing","renewals","reporting"]
const FEE_MODELS = ["percentage","fixed","hybrid","per_unit","none"]
const FREQUENCIES = ["monthly","quarterly","annually","one_off"]
const STATUSES = ["pending","active","paused","expired","terminated"]
function validateFeeConfiguration(feeModel: string, percentage: number | null, fixed: number | null, perUnit: number | null) {
  const values = { fee_percentage: percentage, fixed_fee_amount: fixed, per_unit_fee_amount: perUnit }
  if (feeModel === "none") return { fee_percentage: null, fixed_fee_amount: null, per_unit_fee_amount: null }
  if (feeModel === "percentage") {
    if (percentage === null || percentage <= 0 || percentage > 100) throw new HttpError("Percentage fee must be greater than 0 and no more than 100", 400)
    return { ...values, fixed_fee_amount: null, per_unit_fee_amount: null }
  }
  if (feeModel === "fixed") {
    if (fixed === null || fixed <= 0) throw new HttpError("Fixed management fee must be greater than 0", 400)
    return { ...values, fee_percentage: null, per_unit_fee_amount: null }
  }
  if (feeModel === "hybrid") {
    if (percentage === null || percentage <= 0 || percentage > 100 || fixed === null || fixed <= 0) throw new HttpError("Hybrid fees require a valid percentage and a fixed amount greater than 0", 400)
    return { ...values, per_unit_fee_amount: null }
  }
  if (feeModel === "per_unit") {
    if (perUnit === null || perUnit <= 0) throw new HttpError("Per-unit management fee must be greater than 0", 400)
    return { ...values, fee_percentage: null, fixed_fee_amount: null }
  }
  throw new HttpError("Invalid management fee model", 400)
}

const FIELDS = [
  "unit_id", "agreement_reference", "service_scope", "fee_model",
  "fee_percentage", "fixed_fee_amount", "per_unit_fee_amount", "currency",
  "billing_frequency", "effective_from", "effective_to", "status",
  "lead_member_id", "assigned_member_id", "agreement_document_id", "notes",
] as const

export const PUT = withAuth(async (req, { supabase }, params) => {
  const body = await req.json()
  const fields = pickFields<Record<string, any>>(body, FIELDS)
  const update: Record<string, any> = {}

  if (fields.unit_id !== undefined) update.unit_id = blankToNull(fields.unit_id)
  if (fields.agreement_reference !== undefined) update.agreement_reference = blankToNull(fields.agreement_reference)
  if (fields.service_scope !== undefined) {
    if (!Array.isArray(fields.service_scope) || fields.service_scope.some((service) => !SERVICES.includes(service))) throw new HttpError("Choose valid management services", 400)
    update.service_scope = [...new Set(fields.service_scope)]
  }
  if (fields.fee_model !== undefined) {
    if (!FEE_MODELS.includes(fields.fee_model)) throw new HttpError("Invalid management fee model", 400)
    update.fee_model = fields.fee_model
  }
  for (const field of ["fee_percentage", "fixed_fee_amount", "per_unit_fee_amount"] as const) {
    if (fields[field] !== undefined) update[field] = toNumberOrNull(fields[field])
  }
  if (fields.currency !== undefined) update.currency = String(fields.currency).toUpperCase()
  if (fields.billing_frequency !== undefined) {
    if (!FREQUENCIES.includes(fields.billing_frequency)) throw new HttpError("Invalid billing frequency", 400)
    update.billing_frequency = fields.billing_frequency
  }
  if (fields.effective_from !== undefined) { const date = blankToNull(fields.effective_from); if (!date) throw new HttpError("An agreement start date is required", 400); update.effective_from = date }
  if (fields.effective_to !== undefined) update.effective_to = blankToNull(fields.effective_to)
  if (fields.status !== undefined) {
    if (!STATUSES.includes(fields.status)) throw new HttpError("Invalid agreement status", 400)
    update.status = fields.status
  }
  if (fields.lead_member_id !== undefined) update.lead_member_id = blankToNull(fields.lead_member_id)
  if (fields.assigned_member_id !== undefined) update.assigned_member_id = blankToNull(fields.assigned_member_id)
  if (fields.agreement_document_id !== undefined) update.agreement_document_id = blankToNull(fields.agreement_document_id)
  if (fields.notes !== undefined) update.notes = blankToNull(fields.notes)
  if (!Object.keys(update).length) throw new HttpError("No agreement fields were supplied", 400)
  const { data: current, error: currentError } = await supabase
    .from("property_management_arrangements")
    .select("fee_model, fee_percentage, fixed_fee_amount, per_unit_fee_amount, currency, effective_from, effective_to")
    .eq("id", params.arrangementId)
    .eq("property_id", params.id)
    .maybeSingle()
  if (currentError || !current) throw new HttpError("Management agreement not found or not editable in this workspace", 404)

  const feeModel = update.fee_model ?? current.fee_model
  const fees = validateFeeConfiguration(
    feeModel,
    Object.prototype.hasOwnProperty.call(update, "fee_percentage") ? update.fee_percentage : current.fee_percentage,
    Object.prototype.hasOwnProperty.call(update, "fixed_fee_amount") ? update.fixed_fee_amount : current.fixed_fee_amount,
    Object.prototype.hasOwnProperty.call(update, "per_unit_fee_amount") ? update.per_unit_fee_amount : current.per_unit_fee_amount,
  )
  update.fee_model = feeModel
  Object.assign(update, fees)

  const effectiveFrom = Object.prototype.hasOwnProperty.call(update, "effective_from") ? update.effective_from : current.effective_from
  const effectiveTo = Object.prototype.hasOwnProperty.call(update, "effective_to") ? update.effective_to : current.effective_to
  if (!effectiveFrom || (effectiveTo && effectiveTo < effectiveFrom)) throw new HttpError("Agreement dates are invalid", 400)
  const currency = String(update.currency ?? current.currency).toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) throw new HttpError("Currency must be a three-letter ISO currency code", 400)
  update.currency = currency

  update.updated_at = new Date().toISOString()

  const { data, error } = await supabase
    .from("property_management_arrangements")
    .update(update)
    .eq("id", params.arrangementId)
    .eq("property_id", params.id)
    .select()
    .single()

  if (error?.code === "23P01") throw new HttpError("This agency's unit/service/date scope overlaps an existing active or pending agreement. Adjust the scope or dates.", 409)
  if (error?.code === "23505") throw new HttpError("That agreement reference is already used by this company", 409)
  if (error?.code === "23514" || error?.code === "23503") throw new HttpError("The agreement contains an invalid unit, service scope or team assignment", 400)
  if (error?.code === "42501") throw new HttpError("You need company administrator or manager access to change this agreement.", 403)
  if (error) return dbError("app/api/properties/[id]/management-arrangements/[arrangementId]/route.ts", error, 400)
  if (!data) throw new HttpError("Management agreement not found", 404)
  return successResponse(data)
})

export const DELETE = withAuth(async (_req, { supabase }, params) => {
  const { data, error } = await supabase
    .from("property_management_arrangements")
    .update({ status: "terminated", updated_at: new Date().toISOString() })
    .eq("id", params.arrangementId)
    .eq("property_id", params.id)
    .select("id,status")
    .single()

  if (error?.code === "42501") throw new HttpError("You need company administrator or manager access to terminate this agreement.", 403)
  if (error) return dbError("app/api/properties/[id]/management-arrangements/[arrangementId]/route.ts", error, 400)
  if (!data) throw new HttpError("Management agreement not found", 404)
  return successResponse(data)
})
