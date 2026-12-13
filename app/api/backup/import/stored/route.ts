import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/api"
import { createSafetyBackup, restoreBackup } from "@/lib/backup"
import { BackupPayloadSchema, RestoreOptionsSchema } from "@/lib/system"
import { deleteBackupObject, downloadBackupObject } from "@/lib/storage"

export const runtime = "nodejs"

function validImportPath(userId: string, path: unknown): path is string {
  return typeof path === "string" &&
    path.startsWith(`${userId}/imports/`) &&
    path.endsWith(".json") &&
    !path.includes("..") &&
    !path.includes("\\")
}

export const POST = withAuth(async (request: NextRequest, { userId, supabase }) => {
  const body = await request.json().catch(() => null) as {
    path?: unknown
    on_conflict?: unknown
    dry_run?: unknown
  } | null
  if (!validImportPath(userId, body?.path)) {
    return NextResponse.json({ error: "Invalid temporary backup reference." }, { status: 400 })
  }

  const options = RestoreOptionsSchema.safeParse({
    on_conflict: body.on_conflict,
    dry_run: body.dry_run,
  })
  if (!options.success) return NextResponse.json({ error: "Invalid restore options." }, { status: 400 })

  let raw: unknown
  try {
    raw = await downloadBackupObject(userId, body.path)
  } catch (error) {
    console.error("[backup/import-stored] upload could not be read", error)
    return NextResponse.json({ error: "The uploaded backup could not be opened." }, { status: 422 })
  }

  const parsed = BackupPayloadSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: "This file is not a valid Bower backup." }, { status: 422 })
  }

  let safetyBackupId: string | null = null
  if (!options.data.dry_run) {
    try {
      safetyBackupId = await createSafetyBackup(userId)
    } catch (error) {
      console.error("[backup/import-stored] safety copy could not be created", error)
      try { await deleteBackupObject(userId, body.path) }
      catch (cleanupError) { console.error("[backup/import-stored] temporary upload cleanup failed", cleanupError) }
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
      backup_id: null,
      status: result.status,
      before_counts: result.before_counts,
      after_counts: result.after_counts,
      tables_restored: result.tables_restored,
      error_message: result.errors?.map((entry) => `${entry.table}: ${entry.error}`).join("; ") ?? null,
      finished_at: new Date().toISOString(),
    })
    if (audit.error) console.error("[backup/import-stored] restore audit could not be recorded", audit.error)

    try { await deleteBackupObject(userId, body.path) }
    catch (error) { console.error("[backup/import-stored] temporary upload cleanup failed", error) }
  }

  const status = result.status === "success" ? 200 : result.status === "partial" ? 207 : 422
  return NextResponse.json({ ok: result.status === "success", result, safety_backup_id: safetyBackupId }, { status })
})

export const DELETE = withAuth(async (request: NextRequest, { userId }) => {
  const body = await request.json().catch(() => null) as { path?: unknown } | null
  if (!validImportPath(userId, body?.path)) {
    return NextResponse.json({ error: "Invalid temporary backup reference." }, { status: 400 })
  }
  try {
    await deleteBackupObject(userId, body.path)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[backup/import-stored] temporary upload cleanup failed", error)
    return NextResponse.json({ error: "Temporary upload could not be removed." }, { status: 500 })
  }
})
