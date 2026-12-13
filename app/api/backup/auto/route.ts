import { timingSafeEqualString } from "@/lib/api/secure-compare"
import { NextResponse, type NextRequest } from "next/server"
import { exportBackup, recordBackup, pruneBackupHistory, recordBackupRun } from "@/lib/backup"
import { createServiceClient } from "@/lib/supabase/service"
import { backupFilename } from "@/lib/system"
import { BACKUP_SIZE_LIMIT, deleteBackupObject, uploadBackup } from "@/lib/storage"

export const runtime = "nodejs"

function checkSecret(request: NextRequest): NextResponse | null {
  const expected = process.env.BACKUP_CRON_SECRET || process.env.CRON_SECRET
  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "BACKUP_CRON_SECRET must be configured in production" },
        { status: 503 },
      )
    }
    return null
  }
  const got = request.headers.get("x-cron-secret")
    ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  return timingSafeEqualString(got, expected)
    ? null
    : NextResponse.json({ error: "Forbidden" }, { status: 403 })
}

function isDue(lastRun: string | undefined, frequency: "daily" | "weekly" | "monthly"): boolean {
  if (!lastRun) return true
  const cutoff = new Date()
  if (frequency === "daily") cutoff.setDate(cutoff.getDate() - 1)
  else if (frequency === "weekly") cutoff.setDate(cutoff.getDate() - 7)
  else cutoff.setMonth(cutoff.getMonth() - 1)
  const lastDate = new Date(lastRun)
  return Number.isFinite(lastDate.getTime()) && lastDate < cutoff
}

export async function POST(request: NextRequest) {
  const denied = checkSecret(request)
  if (denied) return denied

  const body = (await request.json().catch(() => ({}))) as { user_id?: string }
  const supabase = createServiceClient()
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase service access is not configured; scheduled backups were not run." },
      { status: 503 },
    )
  }

  const { data: profiles, error: profilesError } = await supabase
    .from("user_profiles")
    .select("user_id, auto_backup_frequency")
    .eq("auto_backup", true)
  if (profilesError) {
    console.error("[backup/auto] profile lookup failed", profilesError)
    return NextResponse.json({ error: "Could not load scheduled backup settings." }, { status: 500 })
  }

  const { data: latest, error: latestError } = await supabase
    .from("backups")
    .select("user_id, created_at")
    .eq("source", "scheduled")
    .order("created_at", { ascending: false })
  if (latestError) {
    console.error("[backup/auto] backup history lookup failed", latestError)
    return NextResponse.json({ error: "Could not load scheduled backup history." }, { status: 500 })
  }

  const lastByUser = new Map<string, string>()
  for (const row of latest ?? []) {
    if (!lastByUser.has(row.user_id)) lastByUser.set(row.user_id, row.created_at)
  }

  const candidates = (profiles ?? []).map((profile) => ({
    userId: profile.user_id,
    frequency: (profile.auto_backup_frequency || "weekly") as "daily" | "weekly" | "monthly",
  }))
  const due = candidates.filter((candidate) =>
    body.user_id
      ? candidate.userId === body.user_id
      : isDue(lastByUser.get(candidate.userId), candidate.frequency),
  )

  const today = new Date().toISOString().slice(0, 10)
  const results: Array<{ userId: string; status: "ok" | "failed"; backupId?: string; error?: string }> = []

  for (const candidate of due) {
    let storedPath: string | null = null
    try {
      const payload = await exportBackup(candidate.userId, undefined, {}, supabase)
      const rowCount = Object.values(payload.counts).reduce((total, count) => total + count, 0)
      const json = JSON.stringify(payload, null, 2)
      const sizeBytes = new TextEncoder().encode(json).length

      let storageKind: "inline" | "storage" = "inline"
      let inlinePayload: typeof payload | null = payload

      if (sizeBytes > BACKUP_SIZE_LIMIT) {
        const filename = backupFilename().replace(/\.json$/, "")
        const uploaded = await uploadBackup(candidate.userId, filename, json)
        if (uploaded.ok) {
          storageKind = "storage"
          storedPath = uploaded.path
          inlinePayload = null
        } else {
          throw new Error(`Private storage upload failed: ${uploaded.error ?? "unknown storage error"}`)
        }
      }

      const backupId = await recordBackup(candidate.userId, {
        label: `Scheduled backup ${today}`,
        kind: "full",
        format: "json",
        size_bytes: sizeBytes,
        row_count: rowCount,
        storage_kind: storageKind,
        storage_path: storedPath,
        payload: inlinePayload,
        metadata: {
          app_version: payload.app_version,
          schema_version: payload.schema_version,
          counts: payload.counts,
          asset_count: payload.assets?.length ?? 0,
          asset_bytes: payload.assets?.reduce((total, asset) => total + asset.size_bytes, 0) ?? 0,
          frequency: candidate.frequency,

        },
        source: "scheduled",
      }, supabase)

      await recordBackupRun(candidate.userId, "success", sizeBytes, rowCount, undefined, supabase)
      try { await pruneBackupHistory(candidate.userId, supabase) }
      catch (pruneError) { console.error("[backup/auto] retention cleanup failed", pruneError) }

      results.push({ userId: candidate.userId, status: "ok", backupId })
    } catch (error) {
      if (storedPath) {
        try { await deleteBackupObject(candidate.userId, storedPath) }
        catch (cleanupError) { console.error("[backup/auto] orphaned object cleanup failed", cleanupError) }
      }
      const message = error instanceof Error ? error.message : "Unknown backup error"
      console.error("[backup/auto] scheduled backup failed", { userId: candidate.userId, error: message })
      await recordBackupRun(candidate.userId, "failed", undefined, undefined, message, supabase)
      results.push({ userId: candidate.userId, status: "failed", error: message })
    }
  }

  const ok = results.every((result) => result.status === "ok")
  return NextResponse.json(
    { ok, ran_at: new Date().toISOString(), due_count: due.length, results },
    { status: ok ? 200 : 207 },
  )
}

// Vercel Cron invokes GET. Keep POST available for a manually triggered run.
export async function GET(request: NextRequest) {
  return POST(request)
}
