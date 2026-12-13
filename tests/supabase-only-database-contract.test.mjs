import test from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const read = (path) => readFileSync(resolve(root, path), "utf8")

test("Supabase is the only runtime database provider", () => {
  const packageJson = JSON.parse(read("package.json"))
  const pnpmLock = read("pnpm-lock.yaml")
  const npmLock = read("package-lock.json")
  const oldDriver = ["@", "neo", "ndatabase", "/serverless"].join("")
  const oldEnvNames = [["DATABASE", "_URL"].join(""), ["POSTGRES", "_URL"].join("")]

  assert.equal(Object.keys(packageJson.dependencies ?? {}).includes(oldDriver), false)
  assert.equal(pnpmLock.includes(oldDriver), false)
  assert.equal(npmLock.includes(oldDriver), false)
  for (const key of oldEnvNames) assert.equal(read(".env.example").includes(key), false)

  assert.equal(existsSync(resolve(root, "lib/db", ["n", "e", "o", "n"].join("") + ".ts")), false)
  assert.equal(existsSync(resolve(root, "lib/db/migrate.ts")), false)
  assert.equal(existsSync(resolve(root, "lib/api/with-db-auth.ts")), false)
  assert.equal(existsSync(resolve(root, "db/migrations")), false)

  const backup = read("lib/backup.ts")
  const health = read("lib/system-health.ts")
  const migrationRun = read("app/api/migrations/run/route.ts")
  const migrationReset = read("app/api/migrations/reset/route.ts")
  const migrationRollback = read("app/api/migrations/rollback/route.ts")
  const encryptionBackfill = read("scripts/backfill-encryption.ts")
  const reconciliationMigration = read("supabase-setup/55-reconciliation-atomic-actions.sql")
  const databaseGuardMigration = read("supabase-setup/60-reconciliation-guards-and-index-cleanup.sql")
  const matchMethodMigration = read("supabase-setup/56-reconciliation-closest-amount-method.sql")
  const intakeMigration = read("supabase-setup/57-public-intake-tables.sql")
  const publicSubmissions = read("lib/api/public-submissions.ts")
  const quotationMigration = read("supabase-setup/58-quotation-contractor-ids.sql")
  const blindIndexMigration = read("supabase-setup/59-pii-blind-indexes.sql")
  const bulkRoute = read("app/api/reconciliation/bulk/route.ts")
  const resolveRoute = read("app/api/reconciliation/resolve/route.ts")
  const matchRoute = read("app/api/reconciliation/match/route.ts")

  assert.match(backup, /function getDbLayer\(supabaseOverride\?: SupabaseClientInstance\): Db\s*\{\s*return supabaseDb\(supabaseOverride\)\s*\}/)
  assert.match(health, /db: "supabase"/)
  for (const route of [migrationRun, migrationReset, migrationRollback]) {
    assert.match(route, /createServiceClient/)
  }
  assert.match(encryptionBackfill, /SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(encryptionBackfill, /createClient\(supabaseUrl, serviceRoleKey/)

  assert.match(reconciliationMigration, /CREATE POLICY reconciliation_audit_insert_own/)
  assert.match(reconciliationMigration, /SECURITY INVOKER/g)
  assert.doesNotMatch(reconciliationMigration, /SECURITY DEFINER/i)
  assert.match(bulkRoute, /reconciliation_reject_many/)
  assert.match(resolveRoute, /reconciliation_save_decision/)
  assert.match(matchRoute, /reconciliation_save_match/)
  assert.match(databaseGuardMigration, /p_decision IS NULL OR p_decision NOT IN/)
  assert.match(databaseGuardMigration, /p_match_method IS NULL OR p_match_method NOT IN/)
  assert.match(databaseGuardMigration, /DROP INDEX IF EXISTS public\.backups_user_idx/)
  assert.match(databaseGuardMigration, /DROP INDEX IF EXISTS public\.managed_landlords_id_uidx/)
  assert.match(databaseGuardMigration, /DROP INDEX IF EXISTS public\.property_photos_property_idx/)
  assert.match(matchMethodMigration, /\x27closest_amount\x27::text/)

  for (const table of ["newsletter_subscribers", "contact_submissions", "support_tickets", "customer_requests", "customer_request_votes"]) {
    assert.ok(intakeMigration.includes(`CREATE TABLE IF NOT EXISTS public.${table}`), table)
    assert.ok(intakeMigration.includes(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`), table)
  }
  assert.match(intakeMigration, /REVOKE ALL ON TABLE[\s\S]*FROM anon, authenticated/)
  assert.match(intakeMigration, /TO service_role/)
  assert.ok(publicSubmissions.includes("createServiceClient()"))
  assert.ok(publicSubmissions.includes('newsletter_subscribers: "email"'))
  assert.ok(publicSubmissions.includes('customer_requests: "slug"'))
  assert.ok(publicSubmissions.includes("RATE_LIMIT_SALT ?? process.env.SUPABASE_SERVICE_ROLE_KEY"))
  assert.doesNotMatch(publicSubmissions, /randomBytes/)
  assert.match(quotationMigration, /ALTER TABLE public\.quotations[\s\S]*ADD COLUMN IF NOT EXISTS contractor_ids uuid\[\]/i)
  for (const column of ["email_blind_index", "phone_blind_index", "msisdn_blind_index"]) {
    assert.ok(blindIndexMigration.includes(column), column)
  }
})
