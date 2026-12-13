import { randomUUID } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/api"
import { createServiceClient } from "@/lib/supabase/service"

export const runtime = "nodejs"

const MAX_IMPORT_BYTES = 120 * 1024 * 1024

export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const body = await request.json().catch(() => null) as { size_bytes?: unknown } | null
  const size = Number(body?.size_bytes)
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_IMPORT_BYTES) {
    return NextResponse.json({ error: "Backup files must be between 1 byte and 120 MB." }, { status: 413 })
  }

  const service = createServiceClient()
  if (!service) return NextResponse.json({ error: "Private backup storage is unavailable." }, { status: 503 })

  const path = `${userId}/imports/${randomUUID()}.json`
  const { data, error } = await service.storage.from("backups").createSignedUploadUrl(path)
  if (error || !data?.token) {
    console.error("[backup/import-upload] signed upload URL failed", error)
    return NextResponse.json({ error: "Could not prepare a secure upload." }, { status: 503 })
  }

  return NextResponse.json({ path, token: data.token, bucket: "backups" })
})
