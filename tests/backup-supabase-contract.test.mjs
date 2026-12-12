import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const read = (path) => readFileSync(resolve(root, path), "utf8")

test("backup exports and restores fail visibly instead of returning empty success", () => {
  const backup = read("lib/backup.ts")
  const system = read("lib/system.ts")
  assert.doesNotMatch(system, /"recurring_expenses"|"document_expiry_reminders"/)\n  assert.match(backup, /Supabase export failed for/)
  assert.match(backup, /Supabase count failed for/)
  assert.match(backup, /Could not record backup metadata/)
  assert.doesNotMatch(backup, /return crypto\.randomUUID\(\)/)
  assert.doesNotMatch(backup, /supabase select failed[\s\S]{0,100}return \[\]/)
  assert.doesNotMatch(backup, /supabase count failed[\s\S]{0,100}return 0/)
})

test("user profile backups are scoped by auth user_id, not the profile row id", () => {
  const backup = read("lib/backup.ts")
  assert.match(backup, /export function ownerColumnFor\(_table: string\): string \{\s*return "user_id"/)
  assert.match(backup, /const keyColumn = "user_id"/)
  assert.match(backup, /table === "user_profiles" \? "user_id" : "id"/)
  assert.match(backup, /candidateColumns\.push\(ownerColumnFor\(table\)\)/)
})

test("scheduled backups use service access, per-user cadence and real storage paths", () => {
  const route = read("app/api/backup/auto/route.ts")
  assert.match(route, /createServiceClient\(\)/)
  assert.match(route, /select\("user_id, auto_backup_frequency"\)/)
  assert.doesNotMatch(route, /select\([^\n]*email/)
  assert.match(route, /exportBackup\(candidate\.userId, undefined, \{\}, supabase\)/)
  assert.match(route, /uploadBackup\(candidate\.userId/)
  assert.match(route, /storagePath = uploaded\.path/)
  assert.match(route, /recordBackup\([\s\S]*?\}, supabase\)/)
  assert.match(route, /status: ok \? 200 : 207/)
})

test("restore endpoint reports partial and failed restores as non-success", () => {
  const route = read("app/api/backup/import/route.ts")
  assert.match(route, /result\.status === "success"/)
  assert.match(route, /result\.status === "partial" \? 207 : 422/)
})

test("migration rollback resolves the companion .rollback.sql file", () => {
  const route = read("app/api/migrations/rollback/route.ts")
  assert.match(route, /patch\.sql\.replace\(\/\\\.sql\$\//)
})
