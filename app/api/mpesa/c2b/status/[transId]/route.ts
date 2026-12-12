import { NextResponse } from "next/server"
import { withAuth } from "@/lib/api"

/**
 * Return only the cached transaction belonging to the authenticated workspace.
 * Unknown transactions are never sent to Daraja as an existence oracle.
 */
export const runtime = "nodejs"

export const GET = withAuth(async (_request, { supabase, userId }, { transId }) => {
  const { data, error } = await supabase
    .from("c2b_transactions")
    .select("id, trans_id, trans_amount, match_status, matched_tenant_id, match_method, created_at")
    .eq("trans_id", transId)
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    console.error("[c2b status] Supabase lookup failed", error)
    return NextResponse.json({ error: "Could not load transaction status" }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: "Transaction not found" }, { status: 404 })

  return NextResponse.json({ cached: true, transaction: data })
})
