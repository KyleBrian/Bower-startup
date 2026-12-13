/**
 * Backup + restore runtime. Supabase is the single database layer.
 * Route handlers enforce the authenticated user boundary; this module
 * keeps table allowlists, payload validation and row ownership stamping.
 */

import { createClient } from "@/lib/supabase/server"
import { createServiceClient } from "@/lib/supabase/service"
import { BACKUP_SIZE_LIMIT, deleteBackupObject, uploadBackup } from "@/lib/storage"
import { APP_VERSION, BACKUP_TABLES, CURRENT_SCHEMA_VERSION, type BackupPayload, type RestoreOptions, type RestoreResult, type SanitisedRow, sanitiseRow, BackupPayloadSchema, RestoreOptionsSchema } from "@/lib/system"

/* ------------------------------------------------------------------ *
 * SQL identifier validation
 * ------------------------------------------------------------------ *
 * The backup subsystem builds raw SQL. Two identifiers can reach it from a
 * request: the TABLE name (POST /api/backup body, and the ?table= segment of
 * /api/backup/csv/[table]) and the COLUMN names (the keys of a row in an
 * uploaded backup file).
 *
 * A column name is especially dangerous: a backup row's keys are fully
 * attacker-controlled (BackupPayloadSchema uses z.record(z.any())), and they
 * were interpolated straight into the INSERT as quoted identifiers WITHOUT
 * escaping the embedded double quote. A key such as
 *
 *   name") values (($1::text || (select current_user))) --
 *
 * produced a valid statement that executed arbitrary SQL and wrote the result
 * into a row the attacker owns. Both identifiers are now validated against a
 * strict pattern AND against the table's real column list before any SQL
 * string is built.
 */

const SAFE_IDENTIFIER = /^[a-z_][a-z0-9_]*$/

export class BackupValidationError extends Error {
  readonly status = 400
  constructor(message: string) {
    super(message)
    this.name = "BackupValidationError"
  }
}

/** True when `name` is a plain lowercase Postgres identifier. */
export function isSafeIdentifier(name: unknown): name is string {
  return typeof name === "string" && SAFE_IDENTIFIER.test(name)
}

/**
 * Every table that may be exported or restored. The table name is an
 * identifier, so it is interpolated into SQL — it must never be caller
 * controlled.
 */
export const BACKUP_TABLE_ALLOWLIST: ReadonlySet<string> = new Set(BACKUP_TABLES as readonly string[])

/** Throws unless `table` is an allowlisted, syntactically safe table name. */
export function assertAllowedBackupTable(table: unknown): string {
  if (!isSafeIdentifier(table)) {
    throw new BackupValidationError("Invalid table name")
  }
  if (!BACKUP_TABLE_ALLOWLIST.has(table)) {
    throw new BackupValidationError(`Table "${table}" is not an allowed backup table`)
  }
  return table
}

/**
 * The column that identifies the owning user for a given table.
 * All backup tables, including `user_profiles`, are scoped by `user_id`.

 */
export function ownerColumnFor(table: string): string {
  if (USER_ID_TABLES.has(table)) return "user_id"
  if (table === "companies") return "owner_id"
  if (COMPANY_ID_TABLES.has(table)) return "company_id"
  if (PROPERTY_ID_TABLES.has(table)) return "property_id"
  if (table === "esign_events") return "request_id"
  return "id"
}

/**
 * Cache of the real column set of each backup table, read once per process
 * from information_schema. Cached so the restore path does not query the
 * catalogue for every row.
 */
export type RestoreMode = "skip" | "replace" | "merge"

export interface BuiltStatement {
  sql: string
  values: unknown[]
  columns: string[]
}

/**
 * Build the COUNT used to size one table for one user.
 */
export function buildExportCount(table: string, keyColumn: string): string {
  assertAllowedBackupTable(table)
  if (!isSafeIdentifier(keyColumn)) {
    throw new BackupValidationError("Invalid owner column")
  }
  return `select count(*)::int as n from public.${table} where ${keyColumn} = $1`
}

/**
 * Build the SELECT used to export one table for one user.
 * Pure — the table name must already be allowlisted.
 */
export function buildExportSelect(table: string, keyColumn: string): string {
  assertAllowedBackupTable(table)
  if (!isSafeIdentifier(keyColumn)) {
    throw new BackupValidationError("Invalid owner column")
  }
  return `select * from public.${table} where ${keyColumn} = $1`
}

/**
 * Build the INSERT used to restore one row.
 *
 * PURE and unit-testable: it takes the table's real column set as an
 * argument, so it needs no database.
 *
 * Throws BackupValidationError — and therefore builds NO SQL at all — when the
 * table is not allowlisted, the row has no columns, a column name fails the
 * identifier pattern, or a column is not one of the table's real columns.
 * Values are always bound as $n parameters and never interpolated.
 */
export function buildRestoreInsert(
  table: string,
  row: Record<string, unknown>,
  allowedColumns: readonly string[],
  mode: RestoreMode,
  conflictColumns: readonly string[] = [],
): BuiltStatement {
  assertAllowedBackupTable(table)

  const allowed = new Set(allowedColumns)
  const columns = Object.keys(row)
  if (columns.length === 0) {
    throw new BackupValidationError("Restore row contains no columns")
  }

  for (const column of columns) {
    if (!isSafeIdentifier(column)) {
      throw new BackupValidationError(`Unsafe column name rejected: ${JSON.stringify(column)}`)
    }
    if (!allowed.has(column)) {
      throw new BackupValidationError(
        `Unknown column "${column}" for table "${table}" — restore rejected`,
      )
    }
  }

  const values = columns.map((c) => row[c])
  const placeholders = columns.map((_, i) => `$${i + 1}`)
  const quoted = columns.map((c) => `"${c}"`)

  let sql = `insert into public.${table} (${quoted.join(",")}) values (${placeholders.join(",")})`

  if (mode === "skip") {
    sql += " on conflict do nothing"
  } else {
    if (conflictColumns.length === 0) {
      throw new BackupValidationError(`Restore mode "${mode}" requires conflict columns`)
    }
    for (const c of conflictColumns) {
      if (!allowed.has(c)) {
        throw new BackupValidationError(`Unknown conflict column "${c}"`)
      }
    }
    const target = conflictColumns.map((c) => `"${c}"`).join(",")
    const assignments = columns
      .filter((c) => !conflictColumns.includes(c))
      .map((c) => `"${c}" = $${columns.indexOf(c) + 1}`)
    sql += ` on conflict (${target}) do update set `
    sql += assignments.length
      ? assignments.join(",")
      : `"${conflictColumns[0]}" = excluded."${conflictColumns[0]}"`
  }

  return { sql, values, columns }
}

type SupabaseClientInstance = NonNullable<ReturnType<typeof createServiceClient>>

type BackupScope = {
  companyIds: string[]
  propertyIds: string[]
  esignRequestIds: string[]
}

const USER_ID_TABLES = new Set([
  "properties", "tenants", "rent_payments", "expenses", "maintenance_requests",
  "notes", "documents", "notifications", "property_photos", "tenant_users",
  "mpesa_transactions", "paybills", "c2b_transactions", "contacts", "quotations",
  "damages", "reconciliation_rules", "reconciliation_audit", "managed_landlords",
  "team_members", "property_party_roles", "esign_requests", "sms_settings",
  "sms_messages", "late_fee_policies", "late_fee_charges", "paybill_properties",
  "support_tickets", "user_profiles",
])

const COMPANY_ID_TABLES = new Set([
  "properties", "tenants", "maintenance_requests", "notifications", "paybills",
  "contacts", "managed_landlords", "team_members", "property_management_arrangements",
  "managed_landlord_properties", "company_events", "landlord_assignments",
  "company_tasks", "company_channels", "company_messages",
])

const PROPERTY_ID_TABLES = new Set([
  "property_units", "property_management_arrangements", "managed_landlord_properties",
  "tenants", "rent_payments", "expenses", "maintenance_requests",
  "notes", "documents", "property_photos", "quotations", "damages", "property_party_roles",
  "paybill_properties",
])

const SERVICE_ONLY_TABLES = new Set(["esign_requests", "esign_events"])

async function loadBackupScope(supa: any, userId: string): Promise<BackupScope> {
  const [ownedCompanies, memberships, ownedProperties, partyRoles, esignRequests] = await Promise.all([
    supa.from("companies").select("id").eq("owner_id", userId),
    supa.from("team_members").select("company_id").eq("user_id", userId),
    supa.from("properties").select("id").eq("user_id", userId),
    supa.from("property_party_roles").select("property_id").eq("user_id", userId),
    supa.from("esign_requests").select("id").eq("user_id", userId),
  ])

  for (const result of [ownedCompanies, memberships, ownedProperties, partyRoles, esignRequests]) {
    if (result.error) throw new Error(`[backup] Could not determine workspace scope: ${result.error.message}`)
  }

  const companyIds = Array.from(new Set([
    ...(ownedCompanies.data ?? []).map((row: any) => row.id),
    ...(memberships.data ?? []).map((row: any) => row.company_id),
  ].filter(Boolean)))

  const companyProperties = companyIds.length
    ? await supa.from("properties").select("id").in("company_id", companyIds)
    : { data: [], error: null }
  if (companyProperties.error) throw new Error(`[backup] Could not load company properties: ${companyProperties.error.message}`)

  const propertyIds = Array.from(new Set([
    ...(ownedProperties.data ?? []).map((row: any) => row.id),
    ...(partyRoles.data ?? []).map((row: any) => row.property_id),
    ...(companyProperties.data ?? []).map((row: any) => row.id),
  ].filter(Boolean)))

  return {
    companyIds,
    propertyIds,
    esignRequestIds: (esignRequests.data ?? []).map((row: any) => row.id),
  }
}

async function selectScopedRows(supa: any, table: string, userId: string, scope: BackupScope): Promise<SanitisedRow[]> {
  const queries: PromiseLike<any>[] = []
  const add = (query: any) => queries.push(query)

  if (USER_ID_TABLES.has(table)) add(supa.from(table).select("*").eq("user_id", userId))
  if (table === "companies") {
    add(supa.from(table).select("*").eq("owner_id", userId))
    if (scope.companyIds.length) add(supa.from(table).select("*").in("id", scope.companyIds))
  }
  if (table === "properties" && scope.propertyIds.length) {
    add(supa.from(table).select("*").in("id", scope.propertyIds))
  }
  if (COMPANY_ID_TABLES.has(table) && scope.companyIds.length) {
    add(supa.from(table).select("*").in("company_id", scope.companyIds))
  }
  if (PROPERTY_ID_TABLES.has(table) && scope.propertyIds.length) {
    add(supa.from(table).select("*").in("property_id", scope.propertyIds))
  }
  if (table === "esign_events" && scope.esignRequestIds.length) {
    add(supa.from(table).select("*").in("request_id", scope.esignRequestIds))
  }

  if (!queries.length) return []
  const results = await Promise.all(queries)
  const rows: any[] = []
  for (const result of results) {
    if (result.error) throw new Error(`[backup] Supabase export failed for ${table}: ${result.error.message}`)
    rows.push(...(result.data ?? []))
  }
  const unique = new Map<string, any>()
  for (const row of rows) unique.set(row.id ?? JSON.stringify(row), row)
  return Array.from(unique.values()).map(sanitiseRow)
}

type Db = {
  select: (table: string, userId: string) => Promise<SanitisedRow[]>
  count: (table: string, userId: string) => Promise<number>
  insert: (table: string, userId: string, rows: SanitisedRow[], onConflict: "skip" | "replace" | "merge", allowedEsignRequestIds: Set<string>) => Promise<{ inserted: number; updated: number; skipped: number; error?: string }>
  deleteForUser: (table: string, userId: string) => Promise<void>
}

const supabaseDb = (supabaseOverride?: SupabaseClientInstance): Db => {
  let scopePromise: Promise<BackupScope> | null = null
  const getClient = async () => supabaseOverride ?? await createClient()
  const getScope = async (supa: any, userId: string) => {
    scopePromise ??= loadBackupScope(supa, userId)
    return scopePromise
  }

  return {
    async select(table, userId) {
      const supa = await getClient()
      const scope = await getScope(supa, userId)
      return selectScopedRows(supa, table, userId, scope)
    },
    async count(table, userId) {
      const supa = createServiceClient() ?? await getClient()
      const scope = await loadBackupScope(supa, userId)
      return (await selectScopedRows(supa, table, userId, scope)).length
    },
    async insert(table, userId, rows, onConflict, allowedEsignRequestIds) {
      if (rows.length === 0) return { inserted: 0, updated: 0, skipped: 0 }
      const supa = SERVICE_ONLY_TABLES.has(table)
        ? createServiceClient() ?? await createClient()
        : await createClient()
      let inserted = 0, updated = 0, skipped = 0
      const failures: string[] = []
      const conflictColumn = ["user_profiles", "late_fee_policies", "sms_settings"].includes(table) ? "user_id" : "id"

      for (const [index, row] of rows.entries()) {
        const safe = row
        if (table === "esign_requests" && safe.user_id !== userId) {
          failures.push(`row ${index + 1}: request owner does not match this account`)
          continue
        }
        if (table === "esign_events" && !allowedEsignRequestIds.has(String(safe.request_id ?? ""))) {
          failures.push(`row ${index + 1}: signature event is outside this account`)
          continue
        }
        try {
          let writeRow = safe
          if (onConflict === "merge") {
            let lookup = supa.from(table).select("*").eq(conflictColumn, safe[conflictColumn])
            if (COMPANY_ID_TABLES.has(table) && typeof safe.company_id === "string") {
              lookup = lookup.eq("company_id", safe.company_id)
            } else if (USER_ID_TABLES.has(table) && !COMPANY_ID_TABLES.has(table)) {
              lookup = lookup.eq("user_id", userId)
            }
            const { data: existing, error: lookupError } = await lookup.maybeSingle()
            if (lookupError) {
              failures.push(`row ${index + 1}: ${lookupError.message}`)
              continue
            }
            if (existing) writeRow = { ...existing, ...safe }
          }

          const result = onConflict === "skip"
            ? await supa.from(table).insert(safe)
            : await supa.from(table).upsert(writeRow, { onConflict: conflictColumn, ignoreDuplicates: false })

          if (result.error?.code === "23505" && onConflict === "skip") skipped++
          else if (result.error) failures.push(`row ${index + 1}: ${result.error.message}`)
          else if (onConflict === "skip") inserted++
          else updated++
        } catch (error) {
          failures.push(`row ${index + 1}: ${error instanceof Error ? error.message : "unknown database error"}`)
        }
      }

      return {
        inserted,
        updated,
        skipped,
        ...(failures.length ? { error: failures.slice(0, 5).join("; ") } : {}),
      }
    },
    async deleteForUser(table, userId) {
      if (!USER_ID_TABLES.has(table)) throw new Error(`[backup] Wipe is not supported for workspace table ${table}`)
      const supa = await createClient()
      const { error } = await supa.from(table).delete().eq("user_id", userId)
      if (error) throw new Error(`[backup] Supabase delete failed for ${table}: ${error.message}`)
    },
  }
}

function getDbLayer(supabaseOverride?: SupabaseClientInstance): Db {
  return supabaseDb(supabaseOverride)
}

// ====================================================================
// Storage assets
// ====================================================================

const MAX_BACKUP_ASSET_BYTES = 80 * 1024 * 1024

type BackupAsset = NonNullable<BackupPayload["assets"]>[number]

async function collectStorageFolder(
  supa: any,
  bucket: "documents" | "avatars",
  folder: string,
  userId: string,
  assets: BackupAsset[],
  seen: Set<string>,
  total: { bytes: number },
  depth = 0,
): Promise<void> {
  if (depth > 8) throw new Error("[backup] Storage folder nesting exceeded the safety limit")
  let offset = 0
  const limit = 1000

  while (true) {
    const { data, error } = await supa.storage.from(bucket).list(folder, {
      limit,
      offset,
      sortBy: { column: "name", order: "asc" },
    })
    if (error) throw new Error(`[backup] Could not list ${bucket} storage: ${error.message}`)
    if (!data?.length) break

    for (const entry of data as any[]) {
      const path = `${folder}/${entry.name}`
      if (path.includes("..") || path.includes("\\")) {
        throw new Error("[backup] Unsafe storage path returned by Supabase")
      }
      if (entry.id == null) {
        await collectStorageFolder(supa, bucket, path, userId, assets, seen, total, depth + 1)
        continue
      }
      if (seen.has(`${bucket}:${path}`)) continue
      const allowedPath = path.startsWith(`${userId}/`) ||
        (bucket === "documents" && path.startsWith(`property-photos/${userId}/`))
      if (!allowedPath) throw new Error("[backup] Storage returned an object outside the account folder")

      const reportedSize = Number(entry.metadata?.size ?? 0)
      if (reportedSize > 0 && total.bytes + reportedSize > MAX_BACKUP_ASSET_BYTES) {
        throw new Error("Workspace files exceed the 80 MB portable-backup limit.")
      }

      const { data: file, error: downloadError } = await supa.storage.from(bucket).download(path)
      if (downloadError || !file) {
        throw new Error(`[backup] Could not read ${bucket}/${path}: ${downloadError?.message ?? "file unavailable"}`)
      }
      const bytes = Buffer.from(await file.arrayBuffer())
      if (total.bytes + bytes.byteLength > MAX_BACKUP_ASSET_BYTES) {
        throw new Error("Workspace files exceed the 80 MB portable-backup limit.")
      }

      assets.push({
        bucket,
        path,
        content_type: entry.metadata?.mimetype || "application/octet-stream",
        size_bytes: bytes.byteLength,
        content_base64: bytes.toString("base64"),
      })
      total.bytes += bytes.byteLength
      seen.add(`${bucket}:${path}`)
    }

    if (data.length < limit) break
    offset += data.length
  }
}

function extractStoragePath(value: unknown, bucket: "documents" | "avatars"): string | null {
  if (typeof value !== "string" || !value.trim()) return null
  let path = value.trim()
  if (/^https?:\/\//i.test(path)) {
    try {
      const pathname = new URL(path).pathname
      const markers = [
        `/storage/v1/object/public/${bucket}/`,
        `/storage/v1/object/sign/${bucket}/`,
        `/storage/v1/object/authenticated/${bucket}/`,
      ]
      const marker = markers.find((candidate) => pathname.includes(candidate))
      if (!marker) return null
      path = pathname.slice(pathname.indexOf(marker) + marker.length)
    } catch {
      return null
    }
  } else if (path.startsWith(`${bucket}/`)) {
    path = path.slice(bucket.length + 1)
  }

  try { path = decodeURIComponent(path) } catch { return null }
  if (!path || path.startsWith("/") || path.includes("..") || path.includes("\\")) return null
  return path
}

async function collectReferencedStorageObject(
  supa: any,
  bucket: "documents" | "avatars",
  path: string,
  assets: BackupAsset[],
  seen: Set<string>,
  total: { bytes: number },
): Promise<void> {
  const key = `${bucket}:${path}`
  if (seen.has(key)) return
  const { data: file, error } = await supa.storage.from(bucket).download(path)
  if (error || !file) {
    throw new Error(`[backup] Could not read referenced file ${bucket}/${path}: ${error?.message ?? "file unavailable"}`)
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  if (total.bytes + bytes.byteLength > MAX_BACKUP_ASSET_BYTES) {
    throw new Error("Workspace files exceed the 80 MB portable-backup limit.")
  }
  assets.push({
    bucket,
    path,
    content_type: file.type || "application/octet-stream",
    size_bytes: bytes.byteLength,
    content_base64: bytes.toString("base64"),
  })
  total.bytes += bytes.byteLength
  seen.add(key)
}

async function exportStorageAssets(
  supa: any,
  userId: string,
  data: Record<string, SanitisedRow[]>,
): Promise<BackupAsset[]> {
  const assets: BackupAsset[] = []
  const seen = new Set<string>()
  const total = { bytes: 0 }
  const service = createServiceClient()
  const storageReader = service ?? supa

  await collectStorageFolder(supa, "documents", userId, userId, assets, seen, total)
  if (service) {
    await collectStorageFolder(service, "documents", `property-photos/${userId}`, userId, assets, seen, total)
  }
  await collectStorageFolder(supa, "avatars", userId, userId, assets, seen, total)

  // Company-scoped records can point to files uploaded by another team member.
  // Only include cross-user objects referenced by rows already inside this backup.
  for (const row of [...(data.documents ?? []), ...(data.property_photos ?? [])]) {
    for (const field of ["storage_path", "file_path", "file_url", "url"]) {
      const path = extractStoragePath(row[field], "documents")
      if (!path) continue
      if (path.startsWith(`${userId}/`) || path.startsWith(`property-photos/${userId}/`)) continue
      await collectReferencedStorageObject(storageReader, "documents", path, assets, seen, total)
    }
  }

  return assets
}

async function restoreStorageAssets(
  supabase: any,
  userId: string,
  assets: BackupAsset[],
  allowedReferencedPaths: Set<string>,
  onConflict: "skip" | "merge" | "replace",
): Promise<string[]> {
  const failures: string[] = []
  const legacyAdmin = createServiceClient()

  for (const asset of assets) {
    const ownPath = asset.path.startsWith(`${userId}/`)
    const legacyPath = asset.bucket === "documents" && asset.path.startsWith(`property-photos/${userId}/`)
    const referencedPath = allowedReferencedPaths.has(`${asset.bucket}:${asset.path}`)
    const validPath = ownPath || legacyPath || referencedPath
    if (!validPath || asset.path.includes("..") || asset.path.includes("\\")) {
      failures.push(`Rejected unsafe storage path: ${asset.path}`)
      continue
    }

    try {
      const bytes = Buffer.from(asset.content_base64, "base64")
      if (bytes.byteLength !== asset.size_bytes) {
        failures.push(`File size check failed: ${asset.path}`)
        continue
      }
      const client = ownPath ? supabase : (legacyAdmin ?? supabase)
      const { error } = await client.storage.from(asset.bucket).upload(asset.path, bytes, {
        contentType: asset.content_type,
        upsert: onConflict === "replace",
      })
      if (error) {
        const alreadyExists = error.statusCode === "409" || /already exists|duplicate/i.test(error.message)
        if (!(alreadyExists && onConflict !== "replace")) failures.push(`${asset.path}: ${error.message}`)
      }
    } catch (error) {
      failures.push(`${asset.path}: ${error instanceof Error ? error.message : "restore failed"}`)
    }
  }

  return failures
}

// ====================================================================
// Export
// ====================================================================

export interface ExportOptions {
  tables?: string[] // empty = all
  include_user?: boolean
  include_assets?: boolean
}

export async function exportBackup(
  userId: string,
  userEmail: string | undefined,
  opts: ExportOptions = {},
  supabaseOverride?: SupabaseClientInstance,
): Promise<BackupPayload> {
  const supa = supabaseOverride ?? createServiceClient() ?? await createClient()
  const db = getDbLayer(supa)
  const requested = opts.tables && opts.tables.length > 0 ? opts.tables : [...BACKUP_TABLES]
  // Defence in depth: even if a caller forgets to validate, the library
  // refuses any table that is not allowlisted.
  const tables = requested.map((table) => assertAllowedBackupTable(table))
  const counts: Record<string, number> = {}
  const data: Record<string, SanitisedRow[]> = {}
  for (const table of tables) {
    const rows = await db.select(table, userId)
    counts[table] = rows.length
    data[table] = rows
  }
  const assets = opts.include_assets === false ? [] : await exportStorageAssets(supa, userId, data)
  return {
    schema_version: CURRENT_SCHEMA_VERSION,
    app_version: APP_VERSION,
    generated_at: new Date().toISOString(),
    user: { id: userId, email: userEmail },
    counts,
    data,
    assets,
  }
}

async function loadAllowedColumns(
  supabase: any,
  table: string,
  candidateColumns: string[],
): Promise<ReadonlySet<string>> {
  const columns = Array.from(new Set(candidateColumns)).filter(isSafeIdentifier)
  const checks = await Promise.all(columns.map(async (column) => {
    const { error } = await supabase.from(table).select(column).limit(0)
    if (!error) return [column, true] as const
    if (error.code === "42703" || error.code === "PGRST204" || /column .* does not exist/i.test(error.message)) {
      return [column, false] as const
    }
    throw new Error(`Could not validate ${table}.${column}: ${error.message}`)
  }))
  return new Set(checks.filter(([, exists]) => exists).map(([column]) => column))
}

// ====================================================================
// Restore
// ====================================================================

export async function restoreBackup(
  userId: string,
  payload: BackupPayload,
  rawOptions: Partial<RestoreOptions> = {},
): Promise<RestoreResult> {
  // Validate the payload
  const parse = BackupPayloadSchema.safeParse(payload)
  if (!parse.success) {
    return {
      status: "failed",
      before_counts: {},
      after_counts: {},
      tables_restored: [],
      errors: [{ table: "(payload)", error: "Invalid backup file" }],
    }
  }
  if (parse.data.user.id !== userId) {
    return {
      status: "failed",
      before_counts: {},
      after_counts: {},
      tables_restored: [],
      errors: [{ table: "(account)", error: "This backup belongs to a different Bower account." }],
    }
  }
  const options = RestoreOptionsSchema.parse(rawOptions)
  const db = getDbLayer()

  const beforeCounts: Record<string, number> = {}
  const afterCounts: Record<string, number> = {}
  const tablesRestored: string[] = []
  const errors: Array<{ table: string; error: string }> = []

  // PRE-FLIGHT: validate every row of every table BEFORE writing anything.
  // A restore that contains an unsafe or unknown column is rejected outright
  // rather than partially applied, so the database can never end up half
  // restored.
  const supabase = await createClient()
  const scopeClient = createServiceClient() ?? supabase
  let currentScope: BackupScope
  try {
    currentScope = await loadBackupScope(scopeClient, userId)
  } catch (error) {
    return {
      status: "failed",
      before_counts: {},
      after_counts: {},
      tables_restored: [],
      errors: [{ table: "(scope)", error: error instanceof Error ? error.message : "Could not verify workspace ownership" }],
    }
  }

  const allowedCompanyIds = new Set(currentScope.companyIds)
  for (const row of parse.data.data.companies ?? []) {
    if (row.owner_id === userId || allowedCompanyIds.has(String(row.id))) {
      if (typeof row.id === "string") allowedCompanyIds.add(row.id)
    }
  }
  const allowedPropertyIds = new Set(currentScope.propertyIds)
  for (const row of parse.data.data.properties ?? []) {
    if (row.user_id === userId || (typeof row.company_id === "string" && allowedCompanyIds.has(row.company_id))) {
      if (typeof row.id === "string") allowedPropertyIds.add(row.id)
    }
  }
  const allowedEsignRequestIds = new Set(currentScope.esignRequestIds)
  for (const row of parse.data.data.esign_requests ?? []) {
    if (row.user_id === userId && typeof row.id === "string") allowedEsignRequestIds.add(row.id)
  }
  const allowedTenantIds = new Set(
    (parse.data.data.tenants ?? [])
      .filter((row) =>
        row.user_id === userId ||
        (typeof row.company_id === "string" && allowedCompanyIds.has(row.company_id)) ||
        (typeof row.property_id === "string" && allowedPropertyIds.has(row.property_id)),
      )
      .map((row) => String(row.id)),
  )

  const rowIsInWorkspace = (table: string, row: SanitisedRow): boolean => {
    const companyId = typeof row.company_id === "string" ? row.company_id : null
    const propertyId = typeof row.property_id === "string" ? row.property_id : null

    if (table === "companies") {
      return row.owner_id === userId || (typeof row.id === "string" && allowedCompanyIds.has(row.id))
    }
    if (table === "properties") {
      if (companyId && !allowedCompanyIds.has(companyId)) return false
      return row.user_id === userId ||
        (companyId !== null && allowedCompanyIds.has(companyId)) ||
        (typeof row.id === "string" && allowedPropertyIds.has(row.id))
    }
    if (table === "esign_requests") {
      const tenantId = typeof row.tenant_id === "string" ? row.tenant_id : null
      return row.user_id === userId && (!tenantId || allowedTenantIds.has(tenantId))
    }
    if (table === "esign_events") return typeof row.request_id === "string" && allowedEsignRequestIds.has(row.request_id)
    if (companyId && COMPANY_ID_TABLES.has(table) && !allowedCompanyIds.has(companyId)) return false
    if (propertyId && PROPERTY_ID_TABLES.has(table) && !allowedPropertyIds.has(propertyId)) return false
    if (USER_ID_TABLES.has(table) && row.user_id !== userId) {
      return Boolean(
        (companyId && allowedCompanyIds.has(companyId)) ||
        (propertyId && allowedPropertyIds.has(propertyId)),
      )
    }
    return true
  }

  for (const [table, rows] of Object.entries(parse.data.data)) {
    if (!BACKUP_TABLES.includes(table as any)) {
      errors.push({ table, error: "Unknown table — skipped" })
      continue
    }
    if (options.tables?.length && !options.tables.includes(table)) continue
    if (rows.length === 0) continue
    let allowedSet: ReadonlySet<string>
    try {
      const candidateColumns = rows.flatMap((row) => Object.keys(row))
      candidateColumns.push(ownerColumnFor(table))
      allowedSet = await loadAllowedColumns(supabase, table, candidateColumns)
    } catch (error) {
      return {
        status: "failed",
        before_counts: {},
        after_counts: {},
        tables_restored: [],
        errors: [{ table, error: error instanceof Error ? error.message : "Could not validate backup columns" }],
      }
    }
    if (allowedSet.size === 0) {
      return {
        status: "failed",
        before_counts: {},
        after_counts: {},
        tables_restored: [],
        errors: [{ table, error: "Could not validate any columns for this table" }],
      }
    }
    for (const row of rows) {
      if (!rowIsInWorkspace(table, row)) {
        return {
          status: "failed",
          before_counts: {},
          after_counts: {},
          tables_restored: [],
          errors: [{ table, error: "Backup row is outside this account's personal or company workspace." }],
        }
      }
      for (const column of Object.keys(row)) {
        if (!isSafeIdentifier(column)) {
          return {
            status: "failed",
            before_counts: {},
            after_counts: {},
            tables_restored: [],
            errors: [{ table, error: `Unsafe column name in the backup file: ${JSON.stringify(column)}` }],
          }
        }
        if (!allowedSet.has(column)) {
          return {
            status: "failed",
            before_counts: {},
            after_counts: {},
            tables_restored: [],
            errors: [{ table, error: `Unknown column "${column}" for table "${table}"` }],
          }
        }
      }
    }
  }

  for (const [table, rows] of Object.entries(parse.data.data)) {
    if (options.tables?.length && !options.tables.includes(table)) continue
    if (!BACKUP_TABLES.includes(table as any)) {
      errors.push({ table, error: "Unknown table — skipped" })
      continue
    }
    if (rows.length === 0) continue

    const sanitized: SanitisedRow[] = rows.map(sanitiseRow)
    beforeCounts[table] = await db.count(table, userId)
    if (options.dry_run) {
      afterCounts[table] = beforeCounts[table] + sanitized.length
      tablesRestored.push(table)
      continue
    }
    const result = await db.insert(table, userId, sanitized, options.on_conflict, allowedEsignRequestIds)
    if (result.error) {
      errors.push({ table, error: result.error })
      if (result.inserted + result.updated > 0) tablesRestored.push(table)
    } else {
      tablesRestored.push(table)
    }
    afterCounts[table] = await db.count(table, userId)
  }

  if (options.dry_run && !options.tables?.length && parse.data.assets?.length) {
    afterCounts.storage_files = parse.data.assets.length
    tablesRestored.push("(files)")
  }

  if (!options.dry_run && (!options.tables?.length) && parse.data.assets?.length) {
    const allowedReferencedPaths = new Set<string>()
    for (const row of [...(parse.data.data.documents ?? []), ...(parse.data.data.property_photos ?? [])]) {
      for (const field of ["storage_path", "file_path", "file_url", "url"]) {
        const path = extractStoragePath(row[field], "documents")
        if (path) allowedReferencedPaths.add(`documents:${path}`)
      }
    }
    const assetFailures = await restoreStorageAssets(supabase, userId, parse.data.assets, allowedReferencedPaths, options.on_conflict)
    if (assetFailures.length) {
      errors.push({ table: "(files)", error: assetFailures.slice(0, 5).join("; ") })
    } else {
      tablesRestored.push("(files)")
    }
  }

  const status: RestoreResult["status"] =
    errors.length === 0 ? "success" : tablesRestored.length === 0 ? "failed" : "partial"

  return { status, before_counts: beforeCounts, after_counts: afterCounts, tables_restored: tablesRestored, errors }
}

// ====================================================================
// Backup metadata persistence
// ====================================================================

export interface BackupRecord {
  id: string
  label: string
  kind: "full" | "properties" | "tenants" | "payments" | "expenses" | "maintenance" | "documents" | "contacts" | "damages" | "quotations"
  format: "json" | "csv-zip"
  size_bytes: number
  row_count: number
  storage_kind: "inline" | "storage"
  storage_path: string | null
  payload: BackupPayload | null
  metadata: Record<string, unknown>
  source: "manual" | "scheduled" | "pre-patch" | "pre-migration"
  created_at: string
}

export async function recordBackup(
  userId: string,
  record: Omit<BackupRecord, "id" | "created_at">,
  supabaseOverride?: SupabaseClientInstance,
): Promise<string> {
  const supa = supabaseOverride ?? await createClient()
  const { data, error } = await supa
    .from("backups")
    .insert({
      user_id: userId,
      label: record.label,
      kind: record.kind,
      format: record.format,
      size_bytes: record.size_bytes,
      row_count: record.row_count,
      storage_kind: record.storage_kind,
      storage_path: record.storage_path,
      payload: record.payload,
      metadata: record.metadata,
      source: record.source,
    })
    .select("id")
    .single()
  if (error) {
    throw new Error(`[backup] Could not record backup metadata: ${error.message}`)
  }
  if (!data?.id) throw new Error("[backup] Backup metadata insert returned no id")
  return data.id
}

export async function recordBackupRun(
  userId: string,
  status: "success" | "failed",
  sizeBytes?: number,
  rowCount?: number,
  errorMessage?: string,
  supabaseOverride?: SupabaseClientInstance,
): Promise<void> {
  const supa = supabaseOverride ?? createServiceClient() ?? await createClient()
  const { error } = await supa.from("backup_runs").insert({
    user_id: userId,
    kind: "full",
    format: "json",
    status,
    size_bytes: sizeBytes ?? 0,
    row_count: rowCount ?? 0,
    error_message: errorMessage?.slice(0, 1000) ?? null,
    finished_at: new Date().toISOString(),
  })
  if (error) console.error("[backup] run audit could not be recorded", error)
}

export async function pruneBackupHistory(
  userId: string,
  supabaseOverride?: SupabaseClientInstance,
): Promise<number> {
  const supa = supabaseOverride ?? await createClient()
  const { data: stale, error } = await supa
    .from("backups")
    .select("id, storage_kind, storage_path")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .range(50, 1049)
  if (error) throw new Error(`[backup] Could not load backup retention list: ${error.message}`)

  let removed = 0
  for (const backup of stale ?? []) {
    if (backup.storage_kind === "storage" && backup.storage_path) {
      await deleteBackupObject(userId, backup.storage_path)
    }
    const { error: deleteError } = await supa
      .from("backups")
      .delete()
      .eq("user_id", userId)
      .eq("id", backup.id)
    if (deleteError) throw new Error(`[backup] Could not prune backup ${backup.id}: ${deleteError.message}`)
    removed++
  }
  return removed
}

export async function createSafetyBackup(userId: string): Promise<string> {
  const current = await exportBackup(userId, undefined)
  const json = JSON.stringify(current, null, 2)
  const sizeBytes = new TextEncoder().encode(json).length
  let storageKind: "inline" | "storage" = "inline"
  let storagePath: string | null = null
  let inlinePayload: BackupPayload | null = current

  if (sizeBytes > BACKUP_SIZE_LIMIT) {
    const uploaded = await uploadBackup(userId, `before-restore-${Date.now()}`, json)
    if (!uploaded.ok) {
      throw new Error(`Safety copy could not be stored: ${uploaded.error ?? "storage unavailable"}`)
    }
    storageKind = "storage"
    storagePath = uploaded.path
    inlinePayload = null
  }

  try {
    const id = await recordBackup(userId, {
      label: `Before restore · ${new Date().toLocaleString("en-KE")}`,
      kind: "full",
      format: "json",
      size_bytes: sizeBytes,
      row_count: Object.values(current.counts).reduce((total, count) => total + count, 0),
      storage_kind: storageKind,
      storage_path: storagePath,
      payload: inlinePayload,
      metadata: {
        app_version: current.app_version,
        schema_version: current.schema_version,
        counts: current.counts,
        asset_count: current.assets?.length ?? 0,
        asset_bytes: current.assets?.reduce((total, asset) => total + asset.size_bytes, 0) ?? 0,
        purpose: "pre-restore-safety-copy",
      },
      source: "manual",
    })
    await recordBackupRun(userId, "success", sizeBytes, Object.values(current.counts).reduce((total, count) => total + count, 0))
    try { await pruneBackupHistory(userId) }
    catch (pruneError) { console.error("[backup] retention cleanup failed", pruneError) }
    return id
  } catch (error) {
    if (storagePath) {
      try { await deleteBackupObject(userId, storagePath) } catch (cleanupError) {
        console.error("[backup] orphaned safety-copy object could not be removed", cleanupError)
      }
    }
    throw error
  }
}

export async function listBackups(userId: string): Promise<BackupRecord[]> {
  const supa = await createClient()
  const { data, error } = await supa
    .from("backups")
    .select("id, label, kind, format, size_bytes, row_count, storage_kind, storage_path, metadata, source, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50)
  if (error) throw new Error(`[backup] Could not list backups: ${error.message}`)
  return (data ?? []).map((r: any) => ({
    id: r.id,
    label: r.label,
    kind: r.kind,
    format: r.format,
    size_bytes: Number(r.size_bytes ?? 0),
    row_count: Number(r.row_count ?? 0),
    storage_kind: r.storage_kind,
    storage_path: r.storage_path,
    payload: null,
    metadata: r.metadata ?? {},
    source: r.source,
    created_at: r.created_at,
  }))
}

export async function getBackup(userId: string, id: string): Promise<BackupRecord | null> {
  const supa = await createClient()
  const { data, error } = await supa
    .from("backups")
    .select("*")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle()
  if (error) throw new Error(`[backup] Could not load backup: ${error.message}`)
  if (!data) return null
  return {
    id: data.id,
    label: data.label,
    kind: data.kind,
    format: data.format,
    size_bytes: Number(data.size_bytes ?? 0),
    row_count: Number(data.row_count ?? 0),
    storage_kind: data.storage_kind,
    storage_path: data.storage_path,
    payload: data.payload ?? null,
    metadata: data.metadata ?? {},
    source: data.source,
    created_at: data.created_at,
  }
}

export async function deleteBackup(userId: string, id: string): Promise<boolean> {
  const supa = await createClient()
  const backup = await getBackup(userId, id)
  if (!backup) return false

  if (backup.storage_kind === "storage" && backup.storage_path) {
    await deleteBackupObject(userId, backup.storage_path)
  }

  const { error } = await supa.from("backups").delete().eq("user_id", userId).eq("id", id)
  if (error) throw new Error(`[backup] Could not delete backup: ${error.message}`)
  return true
}
