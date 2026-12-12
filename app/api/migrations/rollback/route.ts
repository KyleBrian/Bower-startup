import { timingSafeEqualString } from "@/lib/api/secure-compare"
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { createClient } from "@/lib/supabase/server"
import { createServiceClient } from "@/lib/supabase/service"
import { PATCH_LOG } from "@/lib/system"

export const runtime = "nodejs"

const Schema = z.object({
  patch_id: z.string(),
  confirm: z.boolean().default(false),
})

async function checkSecret(request: NextRequest) {
  const expected = process.env.MIGRATION_SECRET
  const got = request.headers.get("x-migration-secret")
    ?? request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "")

  if (expected && timingSafeEqualString(got, expected)) return null
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: expected ? "Forbidden" : "MIGRATION_SECRET must be configured in production" },
      { status: expected ? 403 : 503 },
    )
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 })
}

export async function POST(request: NextRequest) {
  const denied = await checkSecret(request)
  if (denied) return denied

  const parse = Schema.safeParse(await request.json().catch(() => ({})))
  if (!parse.success) {
    return NextResponse.json({ error: parse.error.issues[0]?.message ?? "Invalid input" }, { status: 400 })
  }
  if (!parse.data.confirm) {
    return NextResponse.json({ error: "Set confirm: true to acknowledge this will downgrade the schema version." }, { status: 400 })
  }

  const patch = PATCH_LOG.find((item) => item.id === parse.data.patch_id)
  if (!patch) {
    return NextResponse.json({ error: `Unknown patch ${parse.data.patch_id}` }, { status: 404 })
  }
  if (patch.reversible === false) {
    return NextResponse.json({ error: `Patch ${patch.id} is marked irreversible` }, { status: 409 })
  }

  const supabase = createServiceClient()
  if (!supabase) {
    return NextResponse.json(
      { error: "The Supabase service connection is not configured; no rollback was run." },
      { status: 503 },
    )
  }

  const rollbackFile = patch.sql ? patch.sql.replace(/\\.sql$/, ".rollback.sql") : null
  let rollbackSql: string | null = null
  if (rollbackFile) {
    try {
      rollbackSql = await readFile(path.join(process.cwd(), "supabase-setup", rollbackFile), "utf8")
    } catch {
      // No companion rollback file: retain the documented bookkeeping-only
      // recovery behaviour, and make that limitation explicit in the response.
    }
  }

  let executed = false
  if (rollbackSql) {
    const { error } = await supabase.rpc("exec_sql", { p_sql: rollbackSql })
    if (error) {
      return NextResponse.json(
        { error: "Rollback SQL failed; patch history was left unchanged: " + error.message },
        { status: 500 },
      )
    }
    executed = true
  }

  const { error: deleteError } = await supabase.from("patches").delete().eq("id", patch.id)
  if (deleteError) {
    return NextResponse.json(
      { error: "Rollback SQL completed, but the patch history could not be updated: " + deleteError.message },
      { status: 500 },
    )
  }

  const { data: version, error: versionError } = await supabase
    .from("system_version")
    .select("schema_version")
    .eq("id", 1)
    .maybeSingle()

  if (versionError) {
    return NextResponse.json(
      { error: "Patch history was removed, but the schema version could not be read: " + versionError.message },
      { status: 500 },
    )
  }

  if (version) {
    const { error: updateError } = await supabase
      .from("system_version")
      .update({
        schema_version: Math.max(0, Number(version.schema_version) - 1),
        last_patch_id: null,
        installed_at: new Date().toISOString(),
      })
      .eq("id", 1)
    if (updateError) {
      return NextResponse.json(
        { error: "Patch history was removed, but the schema version could not be updated: " + updateError.message },
        { status: 500 },
      )
    }
  }

  return NextResponse.json({
    ok: true,
    patch_id: patch.id,
    rollback_executed: executed,
    note: executed
      ? "Rollback SQL was applied through Supabase. Schema version decremented."
      : "No companion rollback file was found. Patch history and schema version were updated, but the schema changes remain in the database and may require manual cleanup.",
  })
}
