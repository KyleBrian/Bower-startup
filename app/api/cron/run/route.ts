import { timingSafeEqualString } from "@/lib/api/secure-compare"
import { errorResponse, successResponse } from "@/lib/api"
import { createServiceClient } from "@/lib/supabase/service"

export const runtime = "nodejs"

const SCANS = {
  lease: "run_lease_expiry_scan",
  recurring: "run_recurring_expenses",
  document: "run_document_expiry_scan",
  maintenance: "run_maintenance_reminder_scan",
} as const

type ScanName = keyof typeof SCANS

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET
  if (process.env.NODE_ENV === "production" && !secret) {
    return errorResponse("CRON_SECRET must be configured in production", 503)
  }
  if (secret) {
    const auth = req.headers.get("authorization") || ""
    const got = auth.replace(/^Bearer\s+/i, "").trim()
    if (!timingSafeEqualString(got, secret)) {
      return errorResponse("Forbidden: missing or invalid CRON_SECRET", 403)
    }
  }

  if (new URL(req.url).searchParams.get("migrate") === "1") {
    return errorResponse("Database migrations are managed by the release process", 400)
  }

  const supabase = createServiceClient()
  if (!supabase) return errorResponse("Server database service is not configured", 503)

  const body = await req.json().catch(() => ({})) as { only?: string }
  const requested = body.only
  if (requested && !(requested in SCANS)) {
    return errorResponse("Unknown scan requested", 400)
  }

  const selected = requested ? [requested as ScanName] : Object.keys(SCANS) as ScanName[]
  const summary: Record<string, number> = {}
  for (const name of selected) {
    const { data, error } = await supabase.rpc(SCANS[name])
    if (error) {
      console.error(`[cron] ${name} scan failed`, error)
      return errorResponse("Scheduled scan failed", 500)
    }
    summary[name] = Number(data) || 0
  }

  return successResponse({ ...summary, ran_at: new Date().toISOString() })
}

export const GET = POST
