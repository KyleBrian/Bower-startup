import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/api"

const schema = z.object({
  transaction_ids: z.array(z.string().trim().min(1).max(80)).min(1).max(100),
  decision: z.enum(["rejected"]),
  note: z.string().trim().max(500).optional(),
})

export const runtime = "nodejs"

export const POST = withAuth(async (request, { supabase }) => {
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Invalid bulk decision." }, { status: 400 })

  const { data, error } = await supabase.rpc("reconciliation_reject_many", {
    p_trans_ids: parsed.data.transaction_ids,
    p_note: parsed.data.note ?? null,
  })
  if (error) {
    console.error("[reconciliation/bulk] atomic rejection failed", error)
    return NextResponse.json({ error: "Could not complete the bulk decision." }, { status: 500 })
  }

  const processed = Number(data) || 0
  if (!processed) return NextResponse.json({ error: "No matching transactions found." }, { status: 404 })
  return NextResponse.json({ ok: true, processed })
})
