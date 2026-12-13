import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const read = (path) => readFileSync(resolve(root, path), "utf8")

test("backup exports and restores fail visibly instead of returning empty success", () => {
  const backup = read("lib/backup.ts")
  const system = read("lib/system.ts")
  assert.doesNotMatch(system, /"recurring_expenses"|"document_expiry_reminders"/)
  assert.match(backup, /Supabase export failed for/)
  assert.match(backup, /async count\(table, userId\)[\s\S]*?selectScopedRows/)
  assert.match(backup, /Could not record backup metadata/)
  assert.doesNotMatch(backup, /return crypto\.randomUUID\(\)/)
  assert.doesNotMatch(backup, /supabase select failed[\s\S]{0,100}return \[\]/)
  assert.doesNotMatch(backup, /supabase count failed[\s\S]{0,100}return 0/)
})

test("user profile backups are scoped by auth user_id, not the profile row id", () => {
  const backup = read("lib/backup.ts")
  assert.match(backup, /export function ownerColumnFor\(table: string\): string/)
  assert.match(backup, /if \(USER_ID_TABLES\.has\(table\)\) return "user_id"/)
  assert.match(backup, /if \(table === "companies"\) return "owner_id"/)
  assert.match(backup, /\["user_profiles", "late_fee_policies", "sms_settings"\]\.includes\(table\) \? "user_id" : "id"/)
  assert.match(backup, /candidateColumns\.push\(ownerColumnFor\(table\)\)/)
})

test("scheduled backups use service access, per-user cadence and real storage paths", () => {
  const route = read("app/api/backup/auto/route.ts")
  assert.match(route, /createServiceClient\(\)/)
  assert.match(route, /select\("user_id, auto_backup_frequency"\)/)
  assert.doesNotMatch(route, /select\([^\n]*email/)
  assert.match(route, /exportBackup\(candidate\.userId, undefined, \{\}, supabase\)/)
  assert.match(route, /uploadBackup\(candidate\.userId/)
  assert.match(route, /storedPath = uploaded\.path/)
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

test("full backups include property relationships and company workspace records", () => {
  const system = read("lib/system.ts")
  const backup = read("lib/backup.ts")
  for (const table of [
    "companies", "team_members", "managed_landlords", "property_units",
    "property_management_arrangements", "property_party_roles",
    "managed_landlord_properties", "company_events", "company_tasks",
    "company_channels", "company_messages", "esign_requests", "sms_messages",
  ]) assert.match(system, new RegExp(`"${table}"`))
  assert.match(backup, /loadBackupScope/)
  assert.match(backup, /selectScopedRows/)
  assert.match(backup, /COMPANY_ID_TABLES/)
  assert.match(backup, /PROPERTY_ID_TABLES/)
})

test("automatic backup preferences use an authenticated settings route, not the cron endpoint", () => {
  const component = read("components/backup-manager.tsx")
  const schedule = read("app/api/backup/schedule/route.ts")
  const cron = read("app/api/backup/auto/route.ts")
  assert.match(component, /fetch\("\/api\/backup\/schedule"/)
  assert.match(schedule, /withAuth/)
  assert.match(schedule, /auto_backup_frequency/)
  assert.match(cron, /checkSecret/)
})

test("restores preserve a safety copy and write an audit record", () => {
  const route = read("app/api/backup/import/route.ts")
  const backup = read("lib/backup.ts")
  assert.match(backup, /Before restore/)
  assert.match(backup, /purpose: "pre-restore-safety-copy"/)
  assert.match(route, /from\("restore_runs"\)/)
  assert.match(backup, /different Bower account/)
})

test("deleting a backup removes its private storage object before metadata", () => {
  const backup = read("lib/backup.ts")
  const storage = read("lib/storage.ts")
  assert.match(backup, /deleteBackupObject\(userId, backup\.storage_path\)/)
  assert.match(storage, /storage\.from\(BUCKET\)\.remove\(\[path\]\)/)
})

test("portable backups include private document and image bytes, not just database paths", () => {
  const system = read("lib/system.ts")
  const backup = read("lib/backup.ts")
  const storage = read("lib/storage.ts")
  assert.match(system, /content_base64: z\.string\(\)/)
  assert.match(backup, /exportStorageAssets/)
  assert.match(backup, /collectStorageFolder/)
  assert.match(backup, /restoreStorageAssets/)
  assert.match(backup, /MAX_BACKUP_ASSET_BYTES/)
  assert.match(storage, /uploadToSignedUrl|downloadBackupObject/)
})

test("large uploaded backup files use a signed private-storage path", () => {
  const upload = read("app/api/backup/import/upload-url/route.ts")
  const stored = read("app/api/backup/import/stored/route.ts")
  const component = read("components/backup-manager.tsx")
  assert.match(upload, /createSignedUploadUrl/)
  assert.match(stored, /downloadBackupObject/)
  assert.match(stored, /validImportPath/)
  assert.match(component, /uploadToSignedUrl/)
  assert.match(component, /api\/backup\/import\/stored/)
})

test("Vercel Cron runs the daily backup worker with the shared cron secret", () => {
  const vercel = read("vercel.json")
  const route = read("app/api/backup/auto/route.ts")
  assert.match(vercel, /\/api\/backup\/auto/)
  assert.match(route, /process\.env\.BACKUP_CRON_SECRET \|\| process\.env\.CRON_SECRET/)
  assert.match(route, /export async function GET\(request: NextRequest\)[\s\S]*?return POST\(request\)/)
})

test("backup retention removes old metadata and private objects together", () => {
  const backup = read("lib/backup.ts")
  assert.match(backup, /pruneBackupHistory/)
  assert.match(backup, /range\(50, 1049\)/)
  assert.match(backup, /deleteBackupObject\(userId, backup\.storage_path\)/)
})

test("backup attempts are audited and surfaced in Settings", () => {
  const backup = read("lib/backup.ts")
  const page = read("app/dashboard/settings/backup/page.tsx")
  const component = read("components/backup-manager.tsx")
  assert.match(backup, /from\("backup_runs"\)/)
  assert.match(page, /from\("backup_runs"\)/)
  assert.match(component, /label="Last run"/)
})

test("company workspace backups include referenced files uploaded by other members", () => {
  const backup = read("lib/backup.ts")
  assert.match(backup, /data\.documents/)
  assert.match(backup, /data\.property_photos/)
  assert.match(backup, /collectReferencedStorageObject/)
  assert.match(backup, /allowedReferencedPaths/)
  assert.match(backup, /referencedPath/)
})

test("co-owned properties are included through property-party relationships", () => {
  const backup = read("lib/backup.ts")
  assert.match(backup, /table === "properties" && scope\.propertyIds\.length/)
  assert.match(backup, /allowedPropertyIds\.has\(row\.id\)/)
  assert.match(backup, /partyRoles/)
})

test("file restore follows the selected skip, merge or replace policy", () => {
  const backup = read("lib/backup.ts")
  assert.match(backup, /upsert: onConflict === "replace"/)
  assert.match(backup, /alreadyExists && onConflict !== "replace"/)
})

test("backup export refuses payloads that the restore path cannot read", () => {
  const storage = read("lib/storage.ts")
  assert.match(storage, /BACKUP_MAX_BYTES = 120 \* 1024 \* 1024/)
  assert.match(storage, /sizeBytes > BACKUP_MAX_BYTES/)
  assert.match(storage, /Backup exceeds the 120 MB portable-file limit/)
})
