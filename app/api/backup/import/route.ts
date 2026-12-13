import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/api"
import { createSafetyBackup, restoreBackup } from "@/lib/backup"
import { BackupPayloadSchema, RestoreOptionsSchema } from "@/lib/system"

/**
 * POST /api/backup/import
 * Restore from a previously exported backup.
 *
 * Body: {
 *   payload: { ...BackupPayload },
 *   options?: {
 *     tables?: string[],
 *     on_conflict?: 'skip' | 'replace' | 'merge',
 *     dry_run?: boolean,
 *   }
 * }
 */
export const runtime = "nodejs"

export const POST = withAuth(async (request, { userId, supabase }) => {
  const body = (await request.json().catch(() => null)) as {
    payload?: unknown
    options?: unknown
  } | null
  if (!body?.payload) {
    return NextResponse.json({ error: "Missing payload" }, { status: 400 })
  }

  // Validate payload shape
  const parse = BackupPayloadSchema.safeParse(body.payload)
  if (!parse.success) {
    return NextResponse.json(
      {
        error: "Invalid backup file",
        issues: parse.error.issues.slice(0, 5).map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 },
    )
  }

  // Validate options
  const optionsParsed = body.options
    ? RestoreOptionsSchema.safeParse(body.options)
    : { success: true, data: RestoreOptionsSchema.parse({}) }
  if (!optionsParsed.success) {
    return NextResponse.json({ error: "Invalid restore options" }, { status: 400 })
  }

  let safetyBackupId: string | null = null

  if (!optionsParsed.data.dry_run) {
    try {
      safetyBackupId = await createSafetyBackup(userId)
    } catch (error) {
      console.error("[backup/import] safety copy could not be created", error)
      return NextResponse.json(
        { error: "A safety copy could not be created. Restore was not started." },
        { status: 503 },
      )
    }
  }

  const result = await restoreBackup(userId, parse.data, optionsParsed.data)
  if (!optionsParsed.data.dry_run) {
    const audit = await supabase.from("restore_runs").insert({
      user_id: userId,
      backup_id: null,
      status: result.status,
      before_counts: result.before_counts,
      after_counts: result.after_counts,
      tables_restored: result.tables_restored,
      error_message: result.errors?.map((entry) => `${entry.table}: ${entry.error}`).join("; ") ?? null,
      finished_at: new Date().toISOString(),
    })
    if (audit.error) console.error("[backup/import] restore audit could not be recorded", audit.error)
  }

  const status = result.status === "success" ? 200 : result.status === "partial" ? 207 : 422
  return NextResponse.json({ ok: result.status === "success", result, safety_backup_id: safetyBackupId }, { status })
})