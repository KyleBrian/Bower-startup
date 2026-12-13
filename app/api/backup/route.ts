import { NextResponse, type NextRequest } from "next/server"
import { withAuth, errorResponse } from "@/lib/api"
import {
  exportBackup,
  recordBackup,
  listBackups,
  pruneBackupHistory,
  recordBackupRun,
  assertAllowedBackupTable,
  BackupValidationError,
} from "@/lib/backup"
import { backupFilename, formatSize, BACKUP_TABLES } from "@/lib/system"
import { deleteBackupObject, uploadBackup, BACKUP_SIZE_LIMIT } from "@/lib/storage"

/**
 * /api/backup
 * GET  — list backups (lightweight list, no payloads)
 * POST — create a full backup (returns payload, records metadata)
 *
 * Both require auth. Users only see / create their own backups.
 *
 * For backups > 5 MB, the JSON is pushed to Supabase Storage
 * ("backups" bucket) and only the path is recorded in the DB. The
 * download endpoint signs a short-lived URL on demand.
 */
export const runtime = "nodejs"

export const GET = withAuth(async (_request, { userId }) => {
  const list = await listBackups(userId)
  return NextResponse.json({ count: list.length, backups: list })
})

export const POST = withAuth(async (request, { userId, supabase }) => {
  const body = (await request.json().catch(() => null)) as {
    label?: string
    tables?: string[]
    source?: "manual" | "scheduled" | "pre-patch" | "pre-migration"
  } | null

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser()
  const email = authUser?.email

  // The table name ends up in an SQL identifier, so it must be allowlisted
  // BEFORE it reaches the export. An unknown table is rejected outright.
  let requestedTables: string[] | undefined
  if (body?.tables && body.tables.length > 0) {
    requestedTables = []
    for (const table of body.tables) {
      try {
        requestedTables.push(assertAllowedBackupTable(table))
      } catch (err) {
        if (err instanceof BackupValidationError) {
          return errorResponse(err.message, 400)
        }
        throw err
      }
    }
  }

  let payload: Awaited<ReturnType<typeof exportBackup>>
  try {
    payload = await exportBackup(userId, email, { tables: requestedTables })
  } catch (error) {
    await recordBackupRun(userId, "failed", undefined, undefined, error instanceof Error ? error.message : "Export failed")
    throw error
  }
  const rowCount = Object.values(payload.counts).reduce((a, b) => a + b, 0)
  const json = JSON.stringify(payload, null, 2)
  const sizeBytes = new TextEncoder().encode(json).length

  const label = body?.label ?? `Manual backup ${new Date().toISOString().slice(0, 16).replace("T", " ")}`
  let storageKind: "inline" | "storage" = "inline"
  let storagePath: string | null = null
  let inlinePayload: typeof payload | null = payload


  if (sizeBytes > BACKUP_SIZE_LIMIT) {
    const filename = backupFilename().replace(/\.json$/, "")
    const up = await uploadBackup(userId, filename, json)
    if (up.ok) {
      storageKind = "storage"
      storagePath = up.path
      inlinePayload = null
    } else {
      console.error("[backup] object storage upload failed", up.error)
      await recordBackupRun(userId, "failed", sizeBytes, rowCount, up.error)
      return errorResponse("The backup is too large for inline storage and could not be saved to private object storage.", 503)
    }
  }

  let id: string
  try {
    id = await recordBackup(userId, {
    label,
    kind: "full",
    format: "json",
    size_bytes: sizeBytes,
    row_count: rowCount,
    storage_kind: storageKind,
    storage_path: storagePath,
    payload: inlinePayload,
    metadata: {
      app_version: payload.app_version,
      schema_version: payload.schema_version,
      counts: payload.counts,
      asset_count: payload.assets?.length ?? 0,
      asset_bytes: payload.assets?.reduce((total, asset) => total + asset.size_bytes, 0) ?? 0,
    },
    source: body?.source ?? "manual",
    })
  } catch (error) {
    if (storagePath) {
      try { await deleteBackupObject(userId, storagePath) }
      catch (cleanupError) { console.error("[backup] orphaned object cleanup failed", cleanupError) }
    }
    await recordBackupRun(userId, "failed", sizeBytes, rowCount, error instanceof Error ? error.message : "Metadata write failed")
    throw error
  }

  await recordBackupRun(userId, "success", sizeBytes, rowCount)
  try { await pruneBackupHistory(userId) }
  catch (pruneError) { console.error("[backup] retention cleanup failed", pruneError) }



  return NextResponse.json({
    ok: true,
    id,
    label,
    filename: backupFilename(),
    size_bytes: sizeBytes,
    size_human: formatSize(sizeBytes),
    row_count: rowCount,
    counts: payload.counts,
    asset_count: payload.assets?.length ?? 0,
    asset_bytes: payload.assets?.reduce((total, asset) => total + asset.size_bytes, 0) ?? 0,
    storage_kind: storageKind,
    storage_path: storagePath,
    payload: inlinePayload,
  })
})

void BACKUP_TABLES