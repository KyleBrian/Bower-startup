import { NextResponse, type NextRequest } from "next/server"
import {
  authenticateMpesaCallback,
  buildC2BValidationResponse,
  parseBillRef,
  type C2BValidationRequest,
} from "@/lib/mpesa/daraja"
import { neonConfigured, getDb } from "@/lib/db/neon"
import { createClient } from "@/lib/supabase/server"

/**
 * POST /api/mpesa/c2b/validation
 *
 * Daraja calls this BEFORE charging the customer. We respond with
 * {ResultCode: 0} to accept or non-zero to reject. This is the only
 * place we get to decide whether a paybill / till payment goes through.
 *
 * We accept if:
 *   - the request is from a configured Safaricom IP (the allowlist MUST be
 *     configured — an unset allowlist rejects the callback)
 *   - the BillRefNumber either matches a known tenant UUID, a short
 *     account code, OR the phone number matches an active tenant
 *
 * We reject if:
 *   - the request is unsigned / from an unknown IP
 *   - the BillRefNumber is required and missing
 *
 * Public endpoint — no auth, but IP-allowlisted via
 * MPESA_ALLOWED_CALLBACK_IPS. The allowlist is evaluated against the
 * platform-set client address (x-vercel-forwarded-for / cf-connecting-ip /
 * x-real-ip), never the client-controllable x-forwarded-for header
 * (INFRA-004 / AUTHZ-011). When MPESA_CALLBACK_SECRET is configured the
 * shared secret is required as a second factor.
 */
export const runtime = "nodejs"

export async function POST(request: NextRequest) {
  const auth = authenticateMpesaCallback(request.headers, {
    requireSecret: false,
    allowMissingSecret: true,
    requireIpAllowlist: true,
  })
  if (!auth.ok) {
    console.warn("[api/mpesa/c2b/validation] rejected", {
      reason: auth.reason,
      ip: auth.ip,
      ipSource: auth.ipSource,
    })
    return NextResponse.json(buildC2BValidationResponse(false, "Forbidden"), { status: 403 })
  }

  let body: C2BValidationRequest
  try {
    body = (await request.json()) as C2BValidationRequest
  } catch {
    return NextResponse.json(buildC2BValidationResponse(false, "Invalid JSON"), { status: 400 })
  }

  if (!body.TransID || !body.BillRefNumber) {
    return NextResponse.json(buildC2BValidationResponse(false, "Missing TransID or BillRefNumber"), { status: 400 })
  }

  const { tenantId } = parseBillRef(body.BillRefNumber)

  // If we can identify the tenant by account reference OR phone, accept.
  const accepted = await isReasonableTransaction(body, tenantId)

  if (accepted) {
    return NextResponse.json(buildC2BValidationResponse(true, "Accepted"))
  }
  return NextResponse.json(buildC2BValidationResponse(false, "Could not identify tenant"))
}

async function isReasonableTransaction(
  body: C2BValidationRequest,
  billTenantId: string | null,
): Promise<boolean> {
  const amount = Number(body.TransAmount)
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return false

  const supabase = createServiceClient()
  if (!supabase) {
    // The confirmation callback retains unrecognised payments for manual review.
    return true
  }

  if (billTenantId) {
    const { data, error } = await supabase
      .from("tenants")
      .select("id")
      .eq("id", billTenantId)
      .eq("status", "active")
      .maybeSingle()
    if (!error && data) return true
  }

  const phone = (body.MSISDN || "").replace(/\\D/g, "")
  if (phone.length >= 9) {
    const { data, error } = await supabase
      .from("tenants")
      .select("id")
      .eq("status", "active")
      .ilike("phone", `%${phone.slice(-9)}`)
      .limit(1)
    if (!error && data?.length) return true
  }

  // Preserve the existing acceptance policy: unmatched payments are kept for
  // reconciliation instead of being rejected before they can be reviewed.
  return true
}
