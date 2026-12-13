import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/api"
import { reconcile, defaultRules, type C2BTransaction, type MatchContext } from "@/lib/reconcile"

export const runtime = "nodejs"

export const POST = withAuth(async (request: NextRequest, { supabase, userId }) => {
  const body = (await request.json().catch(() => null)) as { trans_id?: string; dry_run?: boolean } | null
  if (!body?.trans_id?.trim()) {
    return NextResponse.json({ error: "trans_id required" }, { status: 400 })
  }

  const { data: row, error: transactionError } = await supabase
    .from("c2b_transactions")
    .select("id, paybill_id, trans_id, trans_time, trans_amount, bill_ref_number, msisdn, business_short_code")
    .eq("trans_id", body.trans_id.trim())
    .eq("user_id", userId)
    .maybeSingle()
  if (transactionError) {
    console.error("[reconciliation/match] transaction lookup failed", transactionError)
    return NextResponse.json({ error: "Could not load transaction" }, { status: 500 })
  }
  if (!row) return NextResponse.json({ error: "Transaction not found" }, { status: 404 })

  const today = new Date().toISOString().slice(0, 10)
  const { data: tenantRows, error: tenantsError } = await supabase
    .from("tenants")
    .select("id, full_name, phone, monthly_rent, property_id, lease_end_date, properties(rent_amount)")
    .eq("user_id", userId)
    .eq("status", "active")
    .not("property_id", "is", null)
    .or(`lease_end_date.is.null,lease_end_date.gte.${today}`)
  if (tenantsError) {
    console.error("[reconciliation/match] tenant lookup failed", tenantsError)
    return NextResponse.json({ error: "Could not load tenant matching data" }, { status: 500 })
  }

  const { data: ruleRows, error: rulesError } = await supabase
    .from("reconciliation_rules")
    .select("id, match_by, priority, config")
    .eq("user_id", userId)
    .eq("active", true)
    .order("priority", { ascending: false })
  if (rulesError) {
    console.error("[reconciliation/match] rule lookup failed", rulesError)
    return NextResponse.json({ error: "Could not load reconciliation rules" }, { status: 500 })
  }

  const ctx: MatchContext = {
    tenants: (tenantRows ?? []).map((tenant: any) => {
      const property = Array.isArray(tenant.properties) ? tenant.properties[0] : tenant.properties
      return {
        id: tenant.id,
        full_name: tenant.full_name || "",
        phone: tenant.phone || "",
        expected_rent: tenant.monthly_rent == null ? undefined : Number(tenant.monthly_rent),
        property_id: tenant.property_id,
        property_rent: property?.rent_amount == null ? undefined : Number(property.rent_amount),
        is_active: true,
      }
    }),
    rules: ruleRows?.length
      ? ruleRows.map((rule: any) => ({
          id: rule.id,
          match_by: rule.match_by,
          priority: rule.priority,
          config: rule.config ?? {},
        }))
      : defaultRules,
  }

  const txn: C2BTransaction = {
    trans_id: row.trans_id,
    trans_time: row.trans_time,
    trans_amount: Number(row.trans_amount),
    business_short_code: row.business_short_code || "",
    bill_ref_number: row.bill_ref_number || "",
    msisdn: row.msisdn || "",
    paybill_id: row.paybill_id,
  }

  const result = reconcile(txn, ctx)

  if (!body.dry_run) {
    const { data: savedId, error: saveError } = await supabase.rpc("reconciliation_save_match", {
      p_trans_id: row.trans_id,
      p_tenant_id: result.matched_tenant_id ?? null,
      p_match_method: result.match_method ?? "unmatched",
      p_match_confidence: result.match_confidence ?? 0,
      p_notes: result.notes ?? "",
    })
    if (saveError) {
      console.error("[reconciliation/match] atomic result save failed", saveError)
      if (saveError.code === "P0002") return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
      if (saveError.code === "42501") return NextResponse.json({ error: "Matched tenant is not available in this workspace" }, { status: 403 })
      return NextResponse.json({ error: "Could not save reconciliation result" }, { status: 500 })
    }
    return NextResponse.json({ ok: true, dry_run: false, transaction_id: savedId, result })
  }

  return NextResponse.json({ ok: true, dry_run: true, transaction_id: row.id, result })
})
