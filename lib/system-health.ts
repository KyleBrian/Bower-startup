/**
 * Shared system health probe.
 *
 * One implementation, three consumers:
 *   - GET /api/system/ping          (public machine-readable probe)
 *   - /status                       (public status page)
 *   - /dashboard/settings/system    (workspace health screen)
 *
 * Before this existed the status page hardcoded `allOperational = true` and
 * the settings page hardcoded "Everything is up to date", so both screens
 * reported success even when the database was unreachable.
 *
 * Server-only: this module imports the database drivers.
 */
import { createServiceClient } from "@/lib/supabase/service"

export interface SystemHealth {
  /** True only when the database answered the version check. */
  ok: boolean
  db: "supabase"
  latency_ms: number
  schema_version: string | null
  db_error?: string
  timestamp: string
}

export async function checkSystemHealth(): Promise<SystemHealth> {
  const started = Date.now()
  let schemaVersion: string | null = null
  let dbError: string | undefined

  try {
    const supabase = createServiceClient()
    if (!supabase) {
      throw new Error("Supabase service connection is not configured")
    }

    const { data, error } = await supabase
      .from("system_version")
      .select("schema_version")
      .eq("id", 1)
      .maybeSingle()

    if (error) {
      dbError = error.message
    } else if (data) {
      schemaVersion = String(data.schema_version)
    }
  } catch (err) {
    dbError = err instanceof Error ? err.message : String(err)
    console.error("[system-health] Supabase database check failed", err)
  }

  return {
    ok: schemaVersion !== null,
    db: "supabase",
    latency_ms: Date.now() - started,
    schema_version: schemaVersion,
    db_error: dbError,
    timestamp: new Date().toISOString(),
  }
}
