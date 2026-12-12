import { timingSafeEqualString } from "@/lib/api/secure-compare"
import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createServiceClient } from "@/lib/supabase/service"
import { PATCH_LOG } from "@/lib/system"
import { z } from "zod"

export const runtime = "nodejs"

const Schema = z.object({
  patch_id: z.string().min(1),
  mode: z.enum(["applied", "failed", "missing"]).default("missing"),
})

async function checkAccess(request: NextRequest): Promise<NextResponse | null> {
  const expected = process.env.MIGRATION_SECRET
  const got = request.headers.get("x-migration-secret")
    ?? request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "")

  if (expected && timingSafeEqualString(got, expected)) return null

  if (process.env.NODE_ENV !== "production") {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    return user ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  return NextResponse.json(
    { error: expected ? "Forbidden" : "MIGRATION_SECRET must be configured in production" },
    { status: expected ? 403 : 503 },
  )
}

export async function POST(request: NextRequest) {
  const denied = await checkAccess(request)
  if (denied) return denied

  const parse = Schema.safeParse(await request.json().catch(() => ({})))
  if (!parse.success) {
    return NextResponse.json({ error: parse.error.issues[0]?.message ?? "Invalid input" }, { status: 400 })
  }

  const { patch_id, mode } = parse.data
  if (!PATCH_LOG.some((patch) => patch.id === patch_id)) {
    return NextResponse.json({ error: `Unknown patch_id: ${patch_id}` }, { status: 400 })
  }

  if (mode === "missing") {
    return NextResponse.json({
      ok: true,
      action: "noop (missing patches are auto-detected by the runner)",
      patch_id,
    })
  }

  const supabase = createServiceClient()
  if (!supabase) {
    return NextResponse.json(
      { error: "The Supabase service connection is not configured; patch history was not changed." },
      { status: 503 },
    )
  }

  const result = mode === "applied"
    ? await supabase.from("patches").upsert({
        id: patch_id,
        description: "manually marked applied via reset",
        kind: "schema",
        applied_by: "manual-reset",
      })
    : await supabase.from("patches").delete().eq("id", patch_id)

  if (result.error) {
    return NextResponse.json({ error: "Could not update Supabase patch history: " + result.error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, action: mode, patch_id })
}
