import { NextResponse } from "next/server"
import { withAuth } from "@/lib/api"

export const runtime = "nodejs"

const frequencies = new Set(["daily", "weekly", "monthly"])

export const GET = withAuth(async (_request, { userId, supabase }) => {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("auto_backup, auto_backup_frequency")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    console.error("[backup/schedule] read failed", error)
    return NextResponse.json({ error: "Could not load backup schedule." }, { status: 500 })
  }

  return NextResponse.json({
    enabled: data?.auto_backup ?? false,
    frequency: data?.auto_backup_frequency ?? "weekly",
  })
})

export const POST = withAuth(async (request, { userId, supabase }) => {
  const body = await request.json().catch(() => null) as
    | { enabled?: unknown; frequency?: unknown }
    | null

  if (!body || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "A valid enabled value is required." }, { status: 400 })
  }

  if (body.frequency !== undefined && (typeof body.frequency !== "string" || !frequencies.has(body.frequency))) {
    return NextResponse.json({ error: "Choose a valid backup frequency." }, { status: 400 })
  }

  const update: { auto_backup: boolean; auto_backup_frequency?: string } = {
    auto_backup: body.enabled,
  }
  if (typeof body.frequency === "string") update.auto_backup_frequency = body.frequency

  const { data, error } = await supabase
    .from("user_profiles")
    .update(update)
    .eq("user_id", userId)
    .select("auto_backup, auto_backup_frequency")
    .maybeSingle()

  if (error) {
    console.error("[backup/schedule] save failed", error)
    return NextResponse.json({ error: "Could not save backup schedule." }, { status: 500 })
  }

  if (!data) {
    return NextResponse.json({ error: "Your Bower profile is not ready for backup scheduling." }, { status: 409 })
  }

  return NextResponse.json({
    ok: true,
    enabled: data.auto_backup,
    frequency: data.auto_backup_frequency,
  })
})
