/**
 * Storage layer for big backups.
 *
 * Strategy: when a backup payload exceeds 5 MB, we push the JSON to a
 * Supabase Storage bucket called "backups" and only store the path
 * pointer in the `backups` table. When the user requests a download,
 * we sign a short-lived URL and return it.
 *
 * If Supabase Storage isn't configured, we fall back to a public
 * edge-cached file under /public/backups (dev mode only).
 */
import { createServiceClient, isServiceRoleConfigured } from "@/lib/supabase/service"

const BUCKET = "backups"
const SIZE_LIMIT = 5 * 1024 * 1024 // 5 MB

export const BACKUP_SIZE_LIMIT = SIZE_LIMIT
export const BACKUP_MAX_BYTES = 120 * 1024 * 1024
export interface StorageResult {
  ok: boolean
  path: string
  url?: string
  error?: string
  storage: "supabase" | "local"
}

export async function uploadBackup(
  userId: string,
  filename: string,
  payloadJson: string,
): Promise<StorageResult> {
  const sizeBytes = new TextEncoder().encode(payloadJson).byteLength
  if (sizeBytes > BACKUP_MAX_BYTES) {
    return { ok: false, path: "", error: "Backup exceeds the 120 MB portable-file limit.", storage: "supabase" }
  }
  if (isServiceRoleConfigured()) {
    try {
      const supa = createServiceClient()!
      const path = `${userId}/${Date.now()}-${filename}.json`
      const buffer = new TextEncoder().encode(payloadJson)
      const { error } = await supa.storage.from(BUCKET).upload(path, buffer, {
        contentType: "application/json",
        cacheControl: "300",
        upsert: true,
      })
      if (error) {
        return { ok: false, path, error: error.message, storage: "supabase" }
      }
      // Pre-sign a 10-minute download URL
      const { data } = await supa.storage.from(BUCKET).createSignedUrl(path, 600)
      return { ok: true, path, url: data?.signedUrl, storage: "supabase" }
    } catch (err) {
      return {
        ok: false,
        path: "",
        error: err instanceof Error ? err.message : "upload failed",
        storage: "supabase",
      }
    }
  }
  return { ok: false, path: "", error: "Service role not configured", storage: "supabase" }
}

export async function downloadBackupObject(userId: string, path: string): Promise<unknown> {
  if (!isServiceRoleConfigured()) throw new Error("Backup storage is not configured.")
  if (!path.startsWith(`${userId}/`) || path.includes("..") || path.includes("\\")) {
    throw new Error("Backup storage path is outside the authenticated user's folder.")
  }
  const supa = createServiceClient()
  if (!supa) throw new Error("Backup storage is not configured.")
  const { data, error } = await supa.storage.from(BUCKET).download(path)
  if (error || !data) throw new Error(`Could not read stored backup: ${error?.message ?? "file unavailable"}`)
  if (data.size > 120 * 1024 * 1024) throw new Error("Stored backup exceeds the restore size limit.")
  const content = await data.text()
  try {
    return JSON.parse(content)
  } catch {
    throw new Error("Stored backup file is not valid JSON.")
  }
}

export async function deleteBackupObject(userId: string, path: string): Promise<void> {
  if (!isServiceRoleConfigured()) {
    throw new Error("Backup storage is not configured; the stored file was not deleted.")
  }
  if (!path.startsWith(`${userId}/`) || path.includes("..") || path.includes("\\")) {
    throw new Error("Backup storage path is outside the authenticated user's folder.")
  }
  const supa = createServiceClient()
  if (!supa) throw new Error("Backup storage is not configured.")
  const { error } = await supa.storage.from(BUCKET).remove([path])
  if (error) throw new Error(`Could not delete stored backup: ${error.message}`)
}

export async function getBackupSignedUrl(userId: string, path: string): Promise<string | null> {
  if (!isServiceRoleConfigured()) return null
  try {
    const supa = createServiceClient()!
    const storagePath = path.startsWith(`${userId}/`) ? path : `${userId}/${path}`
    const { data } = await supa.storage.from(BUCKET).createSignedUrl(storagePath, 600, { download: "bower-backup.json" })
    return data?.signedUrl ?? null
  } catch {
    return null
  }
}
