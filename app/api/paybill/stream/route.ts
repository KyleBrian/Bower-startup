import { type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { neonConfigured, getDb } from "@/lib/db/neon"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * GET /api/paybill/stream
 *
 * Server-Sent Events stream of new C2B transactions for the current
 * user. Clients open an EventSource on this URL; the server polls
 * every 2 seconds and emits any new transactions since the last
 * seen TransID. Auto-closes after 5 minutes to keep idle connections
 * from leaking.
 */
export async function GET(_request: NextRequest) {
  const supa = await createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) {
    return new Response("Unauthorized", { status: 401 })
  }

  const encoder = new TextEncoder()
  let lastSeen: string | null = null
  let lastPollAt = Date.now()
  let closed = false

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`event: ${event}\n`))
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
        } catch {/* connection closed */}
      }

      // Initial hello
      send("hello", { user: user.id, ts: new Date().toISOString() })

      const interval = setInterval(async () => {
        if (closed) return
        try {
          const rows = await pollNewTransactions(user.id, lastSeen)
          if (rows.length > 0) {
            lastSeen = rows[0].trans_id
            for (const r of rows) send("c2b", r)
            send("ping", { count: rows.length, lastSeen, ts: new Date().toISOString() })
          } else {
            send("ping", { ts: new Date().toISOString() })
          }
        } catch (err) {
          send("error", { message: err instanceof Error ? err.message : "poll failed" })
        }
      }, 2000)

      // Auto-close after 5 min
      const timeout = setTimeout(() => {
        send("bye", { reason: "idle-timeout" })
        clearInterval(interval)
        try { controller.close() } catch {/* already closed */}
        closed = true
      }, 5 * 60 * 1000)

      // Cleanup on cancel
      const originalCancel = (reason?: unknown) => {
        clearInterval(interval)
        clearTimeout(timeout)
        closed = true
        try { controller.close() } catch {/* */}
      }
      // The runtime will call our cancel
      ;(stream as any)._cancel = originalCancel
    },
    cancel() {
      closed = true
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}

type C2BRow = {
  trans_id: string
  trans_time: string
  trans_amount: number
  business_short_code: string
  bill_ref_number: string
  msisdn: string
  first_name: string
  last_name: string
  match_status: string
  match_method: string | null
  match_confidence: number | null
  matched_tenant_id: string | null
  created_at: string
}

async function pollNewTransactions(userId: string, after: string | null): Promise<C2BRow[]> {
  const supa = await createClient()
  let query = supa
    .from("c2b_transactions")
    .select("trans_id, trans_time, trans_amount, business_short_code, bill_ref_number, msisdn, first_name, last_name, match_status, match_method, match_confidence, matched_tenant_id, created_at, paybill_id, paybills!inner(user_id)")
    .eq("paybills.user_id", userId)
    .order("trans_id", { ascending: false })
    .limit(20)
  if (after) query = query.gt("trans_id", after)

  const { data, error } = await query
  if (error) throw new Error(`Could not poll C2B transactions: ${error.message}`)
  return (data ?? []).map((row: any) => ({
    trans_id: row.trans_id,
    trans_time: row.trans_time,
    trans_amount: Number(row.trans_amount),
    business_short_code: row.business_short_code,
    bill_ref_number: row.bill_ref_number,
    msisdn: row.msisdn,
    first_name: row.first_name,
    last_name: row.last_name,
    match_status: row.match_status,
    match_method: row.match_method,
    match_confidence: row.match_confidence == null ? null : Number(row.match_confidence),
    matched_tenant_id: row.matched_tenant_id,
    created_at: row.created_at,
  }))
}
