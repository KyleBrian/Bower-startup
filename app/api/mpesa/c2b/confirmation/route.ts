import { NextResponse, type NextRequest } from "next/server"
import { authenticateMpesaCallback, type C2BConfirmationRequest } from "@/lib/mpesa/daraja"
import { reconcile, defaultRules, type C2BTransaction, type RuleDef, type TenantCandidate, type MatchContext } from "@/lib/reconcile"
import { createServiceClient } from "@/lib/supabase/service"

/**
 * POST /api/mpesa/c2b/confirmation
 *
 * Daraja calls this AFTER the customer has paid. The body has the full
 * receipt. We:
 *   1. Validate origin (Safaricom IP allowlist)
 *   2. Persist the raw transaction to c2b_transactions
 *   3. Run the reconciliation engine to match it to a tenant
 *   4. If matched, create a corresponding rent_payments row
 *   5. Write a reconciliation_audit entry for the decision
 *
 * Public endpoint, no auth (Daraja can't authenticate).
 *
 * SECURITY (INFRA-004 / AUTHZ-011): the callback is authenticated by the
 * Safaricom IP allowlist, which MUST be configured — an unset allowlist
 * rejects the callback instead of accepting every caller. The allowlist is
 * evaluated against the platform-set client address (x-vercel-forwarded-for
 * / cf-connecting-ip / x-real-ip), never the client-controllable
 * x-forwarded-for header. When MPESA_CALLBACK_SECRET is configured the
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
    console.warn("[api/mpesa/c2b/confirmation] rejected", {
      reason: auth.reason,
      ip: auth.ip,
      ipSource: auth.ipSource,
    })
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Forbidden" }, { status: 403 })
  }

  let body: C2BConfirmationRequest
  try {
    body = (await request.json()) as C2BConfirmationRequest
  } catch {
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid JSON" }, { status: 400 })
  }

  // Daraja expects a 200 with this exact shape.
  const ack = { ResultCode: 0, ResultDesc: "Received" }
  if (!body.TransID) return NextResponse.json(ack, { status: 200 })

  try {
    await processConfirmation(body)
  } catch (err) {
    // Always ack to Daraja — retries would create duplicates. Log for humans.
    console.error("[api/mpesa/c2b/confirmation] processing failed", err)
  }

  return NextResponse.json(ack, { status: 200 })
}

async function processConfirmation(body: C2BConfirmationRequest) {
  const amount = Number(body.TransAmount)
  const billRef = (body.BillRefNumber || "").trim()

  // Build a minimal in-memory txn for the reconciliation engine.
  const txn: C2BTransaction = {
    trans_id: body.TransID,
    trans_time: body.TransTime,
    trans_amount: amount,
    business_short_code: body.BusinessShortCode,
    bill_ref_number: billRef,
    msisdn: body.MSISDN,
    first_name: body.FirstName,
    last_name: body.LastName,
  }

  // Look up the workspace owner via Supabase (the supabase server client
  // resolves the user from cookies if the request came from the dashboard;
  // for Daraja callbacks the user context is the public paybill number —
  // we resolve the owner by matching business_short_code against the
  // `paybills.number` column).
  const owner = await resolveOwnerByShortCode(body.BusinessShortCode)
  if (!owner) {
    console.warn("[c2b] payment destination not found", { shortCode: body.BusinessShortCode })
    return
  }
  txn.paybill_id = owner.paybill_id

  // Fetch candidate tenants + rules.
  const ctx = await buildContext(owner.user_id, owner.paybill_id)
  const result = reconcile(txn, ctx)

  // Persist.
  await persistSupabase({ body, txn, owner, result })

  console.info("[c2b] processed", {
    transId: body.TransID,
    amount,
    matched: result.matched_tenant_id,
    method: result.match_method,
    confidence: result.match_confidence,
  })
}

async function resolveOwnerByShortCode(shortCode: string): Promise<{ user_id: string; paybill_id: string } | null> {
  const supabase = createServiceClient()
  if (!supabase) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for public C2B callbacks")

  const { data, error } = await supabase
    .from("paybills")
    .select("id, user_id")
    .eq("number", shortCode)
    .eq("active", true)
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`Could not resolve C2B destination: ${error.message}`)
  return data ? { user_id: data.user_id, paybill_id: data.id } : null
}

async function buildContext(userId: string, paybillId: string): Promise<MatchContext> {
  const supabase = createServiceClient()
  if (!supabase) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to reconcile C2B payments")

  const today = new Date().toISOString().slice(0, 10)
  const [{ data: tenantRows, error: tenantsError }, { data: ruleRows, error: rulesError }] = await Promise.all([
    supabase
      .from("tenants")
      .select("id, full_name, phone, monthly_rent, property_id, lease_end_date, properties(rent_amount)")
      .eq("user_id", userId)
      .eq("status", "active")
      .not("property_id", "is", null)
      .or(`lease_end_date.is.null,lease_end_date.gte.${today}`),
    supabase
      .from("reconciliation_rules")
      .select("id, match_by, priority, config")
      .eq("user_id", userId)
      .eq("active", true)
      .or(`paybill_id.is.null,paybill_id.eq.${paybillId}`)
      .order("priority", { ascending: false }),
  ])
  if (tenantsError) throw new Error(`Could not load active tenants for reconciliation: ${tenantsError.message}`)
  if (rulesError) throw new Error(`Could not load reconciliation rules: ${rulesError.message}`)

  const tenants: TenantCandidate[] = (tenantRows ?? []).map((row: any) => {
    const property = Array.isArray(row.properties) ? row.properties[0] : row.properties
    return {
      id: row.id,
      full_name: row.full_name || "",
      phone: row.phone || "",
      expected_rent: row.monthly_rent == null ? undefined : Number(row.monthly_rent),
      property_id: row.property_id,
      property_rent: property?.rent_amount == null ? undefined : Number(property.rent_amount),
      is_active: true,
    }
  })
  const rules: RuleDef[] = ruleRows?.length
    ? ruleRows.map((row: any) => ({
        id: row.id,
        match_by: row.match_by,
        priority: row.priority,
        config: row.config ?? {},
      }))
    : [...defaultRules]

  return { tenants, rules }
}

async function persistSupabase(args: {
  body: C2BConfirmationRequest
  txn: C2BTransaction
  owner: { user_id: string; paybill_id: string }
  result: ReturnType<typeof reconcile>
}) {
  // Daraja callbacks have no user session. Use the service role explicitly;
  // falling back to an anonymous cookie client silently loses writes under RLS.
  const supa = createServiceClient()
  if (!supa) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for C2B callback persistence")

  const { data: priorC2B, error: priorErr } = await supa
    .from("c2b_transactions")
    .select("id")
    .eq("trans_id", args.body.TransID)
    .maybeSingle()
  if (priorErr) throw priorErr
  const isNewTransaction = !priorC2B

  const { data: c2bRow, error: txnErr } = await supa
    .from("c2b_transactions")
    .upsert({
      user_id: args.owner.user_id,
      paybill_id: args.owner.paybill_id,
      transaction_type: args.body.TransactionType || null,
      trans_id: args.body.TransID,
      trans_time: args.body.TransTime,
      trans_amount: Number(args.body.TransAmount),
      business_short_code: args.body.BusinessShortCode,
      bill_ref_number: args.body.BillRefNumber || null,
      invoice_number: args.body.InvoiceNumber || null,
      msisdn: args.body.MSISDN || null,
      first_name: args.body.FirstName || null,
      middle_name: args.body.MiddleName || null,
      last_name: args.body.LastName || null,
      match_status: args.result.matched_tenant_id ? "matched" : "unmatched",
      match_method: args.result.match_method,
      match_confidence: args.result.match_confidence,
      matched_tenant_id: args.result.matched_tenant_id,
      raw: args.body,
    }, { onConflict: "trans_id" })
    .select("id")
    .single()
  if (txnErr || !c2bRow) throw new Error("Could not persist C2B transaction: " + (txnErr?.message || "missing row id"))

  let matchedPaymentId: string | null = null
  let decision = args.result.matched_tenant_id ? "matched" : "unmatched"
  if (args.result.matched_tenant_id) {
    const { data: tenant, error: tenantErr } = await supa
      .from("tenants")
      .select("property_id")
      .eq("id", args.result.matched_tenant_id)
      .eq("user_id", args.owner.user_id)
      .maybeSingle()
    if (tenantErr) throw tenantErr

    if (tenant?.property_id) {
      const { data: existing, error: existingErr } = await supa
        .from("rent_payments")
        .select("id")
        .eq("user_id", args.owner.user_id)
        .eq("reference_number", args.body.TransID)
        .maybeSingle()
      if (existingErr) throw existingErr

      if (existing) {
        matchedPaymentId = existing.id
      } else {
        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Nairobi",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date())
        const { data: payment, error: payErr } = await supa
          .from("rent_payments")
          .insert({
            user_id: args.owner.user_id,
            tenant_id: args.result.matched_tenant_id,
            property_id: tenant.property_id,
            amount: Number(args.body.TransAmount),
            due_date: today,
            paid_date: today,
            payment_date: today,
            status: "paid",
            payment_method: "mpesa",
            reference_number: args.body.TransID,
            notes: "Auto-reconciled via " + args.result.match_method + " (TransID " + args.body.TransID + ")",
          })
          .select("id")
          .single()
        if (payErr) throw payErr
        matchedPaymentId = payment.id
      }
    } else {
      decision = "unmatched"
      console.warn("[c2b] matched tenant has no linked property; payment requires review", {
        transactionId: args.body.TransID,
        tenantId: args.result.matched_tenant_id,
      })
    }
  }

  if (matchedPaymentId) {
    const { error } = await supa
      .from("c2b_transactions")
      .update({ matched_payment_id: matchedPaymentId, match_status: "matched" })
      .eq("id", c2bRow.id)
    if (error) throw error
  } else if (decision === "unmatched" && args.result.matched_tenant_id) {
    const { error } = await supa
      .from("c2b_transactions")
      .update({ match_status: "unmatched" })
      .eq("id", c2bRow.id)
    if (error) throw error
  }

  const { data: priorAudit, error: auditLookupErr } = await supa
    .from("reconciliation_audit")
    .select("id")
    .eq("c2b_transaction_id", c2bRow.id)
    .limit(1)
  if (auditLookupErr) throw auditLookupErr
  if (!priorAudit?.length) {
    const { error: auditErr } = await supa.from("reconciliation_audit").insert({
      user_id: args.owner.user_id,
      c2b_transaction_id: c2bRow.id,
      decision,
      matched_tenant_id: decision === "matched" ? args.result.matched_tenant_id : null,
      matched_payment_id: matchedPaymentId,
      confidence: args.result.match_confidence,
      notes: args.result.notes,
    })
    if (auditErr) throw auditErr
  }

  if (isNewTransaction) {
    const { error: counterErr } = await supa.rpc("bump_paybill_counters", {
      p_paybill_id: args.owner.paybill_id,
      p_matched: Boolean(matchedPaymentId),
    })
    if (counterErr) console.warn("[c2b] bump_paybill_counters failed", counterErr.message)
  }
}
