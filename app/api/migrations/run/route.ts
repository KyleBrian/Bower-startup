import { timingSafeEqualString } from "@/lib/api/secure-compare"
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { createServiceClient } from "@/lib/supabase/service"
import { splitSqlStatements } from "@/lib/sql/split-statements"
import { PATCH_LOG, describePatches } from "@/lib/system"
import { readFile } from "node:fs/promises"
import path from "node:path"

export const runtime = "nodejs"

const Schema = z.object({
  patch_ids: z.array(z.string()).optional(),
  dry_run: z.boolean().optional(),
  record: z.boolean().default(true),
})

async function checkAccess(request: NextRequest): Promise<NextResponse | null> {
  const expected = process.env.MIGRATION_SECRET
  const got = request.headers.get("x-migration-secret")
    ?? request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "")

  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "MIGRATION_SECRET must be configured in production" },
        { status: 503 },
      )
    }
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    return user ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  if (timingSafeEqualString(got, expected)) return null

  if (process.env.NODE_ENV !== "production") {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    return user ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 })
}

export async function POST(request: NextRequest) {
  const denied = await checkAccess(request)
  if (denied) return denied

  const parse = Schema.safeParse(await request.json().catch(() => ({})))
  if (!parse.success) {
    return NextResponse.json({ error: parse.error.issues[0]?.message ?? "Invalid input" }, { status: 400 })
  }

  const supabase = createServiceClient()
  if (!supabase) {
    return NextResponse.json(
      { error: "The Supabase service connection is not configured; no migration was run." },
      { status: 503 },
    )
  }

  const { data: appliedRows, error: appliedError } = await supabase.from("patches").select("id")
  if (appliedError) {
    return NextResponse.json({ error: "Could not read migration history from Supabase." }, { status: 500 })
  }
  const applied = new Set((appliedRows ?? []).map((row) => row.id))

  const targets = parse.data.patch_ids
    ? PATCH_LOG.filter((patch) => parse.data.patch_ids!.includes(patch.id))
    : PATCH_LOG

  if (parse.data.patch_ids && targets.length === 0) {
    return NextResponse.json(
      {
        error: "No patch in the log matches those ids. patch_ids are patch ids, not file names.",
        log: describePatches(),
      },
      { status: 400 },
    )
  }

  const results: Array<{ id: string; status: "applied" | "skipped" | "failed"; error?: string }> = []
  for (const patch of targets) {
    if (applied.has(patch.id)) {
      results.push({ id: patch.id, status: "skipped" })
      continue
    }
    if (parse.data.dry_run) {
      results.push({ id: patch.id, status: "applied" })
      continue
    }
    try {
      await applyPatch(supabase, patch, parse.data.record)
      results.push({ id: patch.id, status: "applied" })
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown"
      results.push({ id: patch.id, status: "failed", error: message })
    }
  }

  return NextResponse.json({ ok: results.every((result) => result.status !== "failed"), results, log: describePatches() })
}

async function applyPatch(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  patch: { id: string; description: string; sql?: string; fn?: string },
  record: boolean,
) {
  if (patch.sql) {
    const filePath = path.join(process.cwd(), "supabase-setup", patch.sql)
    const sqlText = await readFile(filePath, "utf8")
    await applySupabaseSql(supabase, sqlText, patch.sql)
  }

  if (record) {
    const { error } = await supabase.from("patches").upsert({
      id: patch.id,
      description: patch.description,
      kind: "schema",
      sql: patch.sql ?? null,
      applied_by: "migrator",
    })
    if (error) throw new Error("Could not record applied patch in Supabase: " + error.message)
  }
}

async function applySupabaseSql(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  sqlText: string,
  file: string,
) {
  const statements = splitSqlStatements(sqlText)
  for (let index = 0; index < statements.length; index += 1) {
    const statement = statements[index]
    const { error } = await supabase.rpc("exec_sql", { p_sql: statement })
    if (error) {
      const preview = statement.length > 400 ? statement.slice(0, 400) + " ..." : statement
      throw new Error(
        "Statement " + (index + 1) + " of " + statements.length +
        " failed in " + file + ": " + error.message + "\\n\\n" + preview,
      )
    }
  }
}
