import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/api"
import { createSafetyBackup, getBackup, restoreBackup } from "@/lib/backup"
import { BackupPayloadSchema, RestoreOptionsSchema } from "@/lib/system"
import { downloadBackupObject } from "@/lib/storage"

export const runtime = "nodejs"

export const POST = withAuth<{ id: string }>(async (request: NextRequest, { userId, supabase }, { id }) => {
  const backup = await getBackup(userId, id)
  if (!backup) return NextResponse.json({ error: "Backup not found." }, { status: 404 })

  const body = await request.json().catch(() => ({})) as {
    on_conflict?: unknown
    dry_run?: unknown
  }
  const options = RestoreOptionsSchema.safeParse({
    on_conflict: body.on_conflict,
    dry_run: body.dry_run,
  })
  if (!options.success) {
    return NextResponse.json({ error: "Invalid restore options." }, { status: 400 })
  }

  let rawPayload: unknown = backup.payload
  if (!rawPayload && backup.storage_kind === "storage" && backup.storage_path) {
    try {
      rawPayload = await downloadBackupObject(userId, backup.storage_path)
    } catch (error) {
      console.error("[backup/restore-saved] stored backup could not be read", error)
      return NextResponse.json({ error: "The stored backup could not be opened." }, { status: 500 })
    }
  }

  const parsed = BackupPayloadSchema.safeParse(rawPayload)
  if (!parsed.success) {
    return NextResponse.json({ error: "This backup file is invalid or incomplete." }, { status: 422 })
  }

  let safetyBackupId: string | null = null
  if (!options.data.dry_run) {
    try {
      safetyBackupId = await createSafetyBackup(userId)
    } catch (error) {
      console.error("[backup/restore-saved] safety copy could not be created", error)
      return NextResponse.json(
        { error: "A safety copy could not be created. Restore was not started." },
        { status: 503 },
      )
    }
  }

  const result = await restoreBackup(userId, parsed.data, options.data)
  if (!options.data.dry_run) {
    const audit = await supabase.from("restore_runs").insert({
      user_id: userId,
      backup_id: id,
      status: result.status,
      before_counts: result.before_counts,
      after_counts: result.after_counts,
      tables_restored: result.tables_restored,
      error_message: result.errors?.map((entry) => `${entry.table}: ${entry.error}`).join("; ") ?? null,
      finished_at: new Date().toISOString(),
    })
    if (audit.error) console.error("[backup/restore-saved] restore audit could not be recorded", audit.error)
  }

  const status = result.status === "success" ? 200 : result.status === "partial" ? 207 : 422
  return NextResponse.json({ ok: result.status === "success", result, safety_backup_id: safetyBackupId }, { status })
})
