import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/api"

const schema = z.object({
  trans_id: z.string().trim().min(1).max(80),
  decision: z.enum(["matched", "rejected"]),
  tenant_id: z.string().uuid().optional(),
  note: z.string().trim().max(500).optional(),
})

export const runtime = "nodejs"

export const POST = withAuth(async (request, { supabase }) => {
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Invalid reconciliation decision." }, { status: 400 })

  const { data, error } = await supabase.rpc("reconciliation_save_decision", {
    p_trans_id: parsed.data.trans_id,
    p_decision: parsed.data.decision,
    p_tenant_id: parsed.data.tenant_id ?? null,
    p_note: parsed.data.note ?? null,
  })
  if (error) {
    if (error.code === "P0002") return NextResponse.json({ error: "Transaction not found." }, { status: 404 })
    if (error.code === "42501") return NextResponse.json({ error: "Tenant is not available in this workspace." }, { status: 403 })
    console.error("[reconciliation/resolve] atomic decision failed", error)
    return NextResponse.json({ error: "Could not save the reconciliation decision." }, { status: 500 })
  }

  return NextResponse.json({ ok: true, transaction_id: data })
})
