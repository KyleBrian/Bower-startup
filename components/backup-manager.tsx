"use client"

import { useState, useTransition, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Panel } from "@/components/dashboard/panel"
import { createClient } from "@/lib/supabase/client"
import { StatCard } from "@/components/dashboard/stat-card"
import { StatusPill } from "@/components/dashboard/status-pill"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import {
  AlertTriangle,
  Clock,
  Download,
  FileArchive,
  FileJson,
  FileText,
  HardDrive,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from "lucide-react"

type Backup = {
  id: string
  label: string
  kind: "full" | "properties" | "tenants" | "payments" | "expenses" | "maintenance" | "documents" | "contacts" | "damages" | "quotations"
  format: "json" | "csv-zip"
  size_bytes: number
  row_count: number
  storage_kind: "inline" | "storage"
  storage_path: string | null
  metadata: Record<string, unknown>
  source: "manual" | "scheduled" | "pre-patch" | "pre-migration"
  created_at: string
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })
}

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString("en-KE", { dateStyle: "medium" })
}

const KIND_TABLES: Record<Backup["kind"], string[]> = {
  full: ["Workspace records + files"],
  properties: ["properties", "property_units", "property_party_roles", "property_management_arrangements"],
  tenants: ["tenants", "tenant_users"],
  payments: ["rent_payments", "mpesa_transactions", "paybills", "c2b_transactions"],
  expenses: ["expenses", "late_fee_policies", "late_fee_charges"],
  maintenance: ["maintenance_requests", "damages", "quotations"],
  documents: ["documents", "property_photos"],
  contacts: ["contacts"],
  damages: ["damages"],
  quotations: ["quotations"],
}

const CSV_GROUPS = [
  { label: "Portfolio", tables: ["properties", "property_units", "property_party_roles", "property_management_arrangements", "managed_landlord_properties"] },
  { label: "People", tables: ["tenants", "contacts", "managed_landlords", "team_members", "tenant_users"] },
  { label: "Operations", tables: ["rent_payments", "expenses", "maintenance_requests", "notes", "documents", "damages"] },
  { label: "Finance", tables: ["paybills", "paybill_properties", "mpesa_transactions", "c2b_transactions", "reconciliation_rules", "reconciliation_audit", "late_fee_policies", "late_fee_charges"] },
  { label: "Company", tables: ["companies", "company_events", "landlord_assignments", "company_tasks", "company_channels", "company_messages"] },
  { label: "Communication", tables: ["notifications", "sms_settings", "sms_messages", "esign_requests", "esign_events", "support_tickets", "user_profiles"] },
] as const

const SOURCE_TONE: Record<Backup["source"], "neutral" | "info" | "warning"> = {
  manual: "neutral",
  scheduled: "info",
  "pre-patch": "warning",
  "pre-migration": "warning",
}

export function BackupManager({ initialBackups, initialSchedule, initialRun, appVersion }: {
  initialBackups: Backup[]
  initialSchedule: { enabled: boolean; frequency: "daily" | "weekly" | "monthly" }
  initialRun: { status: string; finished_at: string | null; error_message: string | null } | null
  appVersion: string
}) {
  const [backups, setBackups] = useState<Backup[]>(initialBackups)
  const [isCreating, startCreating] = useTransition()
  const [isImporting, setIsImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importSuccess, setImportSuccess] = useState<string | null>(null)
  const [importMode, setImportMode] = useState<"skip" | "replace" | "merge">("skip")
  const [autoBackup, setAutoBackup] = useState(initialSchedule.enabled)
  const [autoFrequency, setAutoFrequency] = useState<"daily" | "weekly" | "monthly">(initialSchedule.frequency)
  const [autoSaveStatus, setAutoSaveStatus] = useState<string | null>(null)
  const [isSavingSchedule, setIsSavingSchedule] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function createBackup() {
    startCreating(async () => {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: `Manual backup ${new Date().toLocaleString("en-KE")}` }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        console.error("[backup] create failed", err)
        alert("The backup could not be created. Please try again shortly.")
        return
      }
      const data = await res.json()
      if (data.payload) {
        const blob = new Blob([JSON.stringify(data.payload, null, 2)], { type: "application/json" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = data.filename ?? "bower-backup.json"
        a.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      } else if (data.id) {
        await downloadBackup({ id: data.id, label: data.label ?? "Bower backup" } as Backup)
      } else {
        throw new Error("Backup was saved without a downloadable payload or record id.")
      }
      // Refresh list
      const list = await fetch("/api/backup/list").then((r) => r.json())
      setBackups(list.backups ?? [])
    })
  }

  async function downloadBackup(b: Backup) {
    const res = await fetch(`/api/backup/${b.id}`)
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      console.error("[backup] download failed", err)
      alert("That backup could not be downloaded. Please try again shortly.")
      return
    }
    const data = await res.json()
    if (data.signed_url) {
      // Object-storage path: redirect via signed URL
      const a = document.createElement("a")
      a.href = data.signed_url
      a.download = `${b.label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`
      a.rel = "noopener"
      a.click()
      return
    }
    const backup = data.backup
    if (!backup?.payload) {
      alert("This backup is temporarily unavailable. Please try again shortly.")
      return
    }
    const blob = new Blob([JSON.stringify(backup.payload, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${b.label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function deleteBackup(id: string) {
    if (!confirm("Delete this backup? This cannot be undone.")) return
    const res = await fetch(`/api/backup/${id}`, { method: "DELETE" })
    if (res.ok) {
      setBackups(backups.filter((b) => b.id !== id))
    }
  }

  function startImport() {
    fileInputRef.current?.click()
  }

  async function handleFile(file: File) {
    setIsImporting(true)
    setImportError(null)
    setImportSuccess(null)
    let temporaryPath: string | null = null

    async function cleanTemporaryUpload() {
      if (!temporaryPath) return
      await fetch("/api/backup/import/stored", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: temporaryPath }),
      }).catch(() => undefined)
      temporaryPath = null
    }

    try {
      if (file.size <= 0 || file.size > 120 * 1024 * 1024) {
        throw new Error("Choose a Bower backup between 1 byte and 120 MB.")
      }

      const prepare = await fetch("/api/backup/import/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ size_bytes: file.size }),
      })
      const uploadTarget = await prepare.json()
      if (!prepare.ok) throw new Error(uploadTarget.error ?? "Secure upload could not be prepared.")
      temporaryPath = uploadTarget.path

      const browserSupabase = createClient()
      const { error: uploadError } = await browserSupabase.storage
        .from("backups")
        .uploadToSignedUrl(uploadTarget.path, uploadTarget.token, file, {
          contentType: "application/json",
          upsert: false,
        })
      if (uploadError) throw new Error("The backup file could not be uploaded securely.")

      const endpoint = "/api/backup/import/stored"
      const preflight = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: temporaryPath, on_conflict: importMode, dry_run: true }),
      })
      const preview = await preflight.json()
      if (!preflight.ok || preview.result?.status !== "success") {
        await cleanTemporaryUpload()
        throw new Error(preview.error ?? preview.result?.errors?.[0]?.error ?? "This backup cannot be restored.")
      }

      const tableCount = preview.result.tables_restored?.length ?? 0
      const rowCount = Object.values(preview.result.after_counts ?? {}).reduce(
        (total: number, count: unknown) => total + Number(count || 0), 0,
      )
      const policyLabel = importMode === "skip"
        ? "Skip existing records"
        : importMode === "merge"
          ? "Merge with current records"
          : "Replace matching records"
      const confirmed = window.confirm(
        `Restore ${file.name}?\n${tableCount} data groups · approximately ${rowCount.toLocaleString()} records\n${policyLabel}. Bower will save a safety copy first.`,
      )
      if (!confirmed) {
        await cleanTemporaryUpload()
        return
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: temporaryPath, on_conflict: importMode, dry_run: false }),
      })
      const data = await res.json()
      temporaryPath = null // the server removes the temporary object after an actual restore
      const list = await fetch("/api/backup/list").then((response) => response.json())
      setBackups(list.backups ?? [])
      if (!res.ok || data.result?.status !== "success") {
        const detail = data.result?.errors?.[0]
        setImportError(data.error ?? (detail ? `${detail.table}: ${detail.error}` : "Restore completed with issues. Review the restore report."))
        return
      }
      setImportSuccess(`Restored ${data.result.tables_restored?.length ?? 0} data groups. Safety copy saved.`)
    } catch (err) {
      console.error("[backup] import failed", err)
      setImportError(err instanceof Error ? err.message : "That file is not a valid Bower backup.")
      await cleanTemporaryUpload()
    } finally {
      setIsImporting(false)
    }
  }

  async function restoreSavedBackup(backup: Backup) {
    setIsImporting(true)
    setImportError(null)
    setImportSuccess(null)
    try {
      const endpoint = `/api/backup/${backup.id}/restore`
      const preflight = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ on_conflict: importMode, dry_run: true }),
      })
      const preview = await preflight.json()
      if (!preflight.ok || preview.result?.status !== "success") {
        throw new Error(preview.error ?? preview.result?.errors?.[0]?.error ?? "This backup cannot be restored.")
      }

      const groups = preview.result.tables_restored?.length ?? 0
      const rows = Object.values(preview.result.after_counts ?? {}).reduce(
        (total: number, count: unknown) => total + Number(count || 0), 0,
      )
      const confirmed = window.confirm(
        `Restore "${backup.label}"?\n${groups} data groups · approximately ${rows.toLocaleString()} records\nBower will save a safety copy first.`,
      )
      if (!confirmed) return

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ on_conflict: importMode, dry_run: false }),
      })
      const data = await res.json()
      const list = await fetch("/api/backup/list").then((response) => response.json())
      setBackups(list.backups ?? [])
      if (!res.ok || data.result?.status !== "success") {
        const detail = data.result?.errors?.[0]
        throw new Error(data.error ?? (detail ? `${detail.table}: ${detail.error}` : "Restore completed with issues. Review the restore report."))
      }
      setImportSuccess(`Restored ${data.result.tables_restored?.length ?? 0} data groups. Safety copy saved.`)
    } catch (error) {
      console.error("[backup] saved restore failed", error)
      setImportError(error instanceof Error ? error.message : "The saved backup could not be restored.")
    } finally {
      setIsImporting(false)
    }
  }

  async function saveAutoSchedule(enabled = autoBackup, revertOnFailure = false) {
    setIsSavingSchedule(true)
    setAutoSaveStatus(null)
    try {
      const res = await fetch("/api/backup/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, frequency: autoFrequency }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Could not save schedule")
      setAutoBackup(data.enabled)
      setAutoFrequency(data.frequency)
      setAutoSaveStatus("Saved")
    } catch (error) {
      console.error("[backup] schedule save failed", error)
      if (revertOnFailure) setAutoBackup(!enabled)
      setAutoSaveStatus("Not saved")
    } finally {
      setIsSavingSchedule(false)
    }
  }

  const totalSize = backups.reduce((acc, b) => acc + b.size_bytes, 0)
  const latest = backups[0]

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Total backups"
          value={backups.length}
          icon={FileArchive}
          hint={`${formatSize(totalSize)} stored`}
        />
        <StatCard
          label="Latest backup"
          value={latest ? formatDateOnly(latest.created_at) : "—"}
          icon={Clock}
          hint={latest ? `${formatSize(latest.size_bytes)} · ${latest.row_count.toLocaleString()} rows · ${Number(latest.metadata.asset_count ?? 0)} files` : "Nothing yet"}
        />
        <StatCard
          label="Last run"
          value={initialRun?.status === "success" ? "Success" : initialRun?.status === "failed" ? "Failed" : "Not run"}
          icon={HardDrive}
          hint={initialRun?.finished_at ? formatDate(initialRun.finished_at) : `Bower v${appVersion}`}
        />
      </div>

      <Panel title="Create backup" description="A dated copy of your workspace.">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-lg text-xs leading-5 text-muted-foreground">
            Includes your saved workspace records. A copy is downloaded to your device.
          </p>
          <Button onClick={createBackup} disabled={isCreating} size="sm" className="rounded-lg">
            {isCreating ? (
              <>
                <RefreshCw className="size-3.5 animate-spin" />
                Building…
              </>
            ) : (
              <>
                <Download className="size-3.5" />
                Create & download
              </>
            )}
          </Button>
        </div>
      </Panel>

      <Panel title="Restore" description="Upload a backup you downloaded earlier.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="conflict-mode">If a row already exists</Label>
            <Select value={importMode} onValueChange={(v) => setImportMode(v as "skip" | "replace" | "merge")}>
              <SelectTrigger id="conflict-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="skip">Skip — keep what&apos;s there</SelectItem>
                <SelectItem value="merge">Merge — keep fields missing from the backup</SelectItem>
                <SelectItem value="replace">Replace matching records</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col items-start gap-1.5 rounded-xl border border-dashed border-border/80 bg-background/60 px-4 py-3">
            <p className="text-[13px] font-medium text-foreground">Backup file</p>
            <p className="text-[11px] leading-4 text-muted-foreground">
              Bower JSON backup · up to 120 MB.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleFile(f)
                e.target.value = ""
              }}
            />
            <Button
              onClick={startImport}
              disabled={isImporting}
              variant="outline"
              size="sm"
              className="mt-1 rounded-lg bg-card"
            >
              {isImporting ? (
                <>
                  <RefreshCw className="size-3.5 animate-spin" />
                  Restoring…
                </>
              ) : (
                <>
                  <Upload className="size-3.5" />
                  Upload backup file
                </>
              )}
            </Button>
          </div>
        </div>

        {importError ? (
          <div className="mt-4 rounded-xl border border-destructive/25 bg-destructive/[0.05] px-4 py-3 text-sm text-destructive">
            <span className="font-semibold">Restore failed. </span>
            {importError}
          </div>
        ) : null}

        {importSuccess ? (
          <div className="mt-4 rounded-xl border border-success/25 bg-success/[0.05] px-4 py-3 text-sm text-success">
            <span className="font-semibold">Restore complete. </span>
            {importSuccess}
          </div>
        ) : null}
      </Panel>

      <Panel title="Automatic backups" description="A scheduled copy, kept alongside your manual backups.">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/60 px-4 py-3">
          <div className="min-w-0">
            <Label htmlFor="auto-backup" className="text-[13px] font-medium">
              Schedule automatic backups
            </Label>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              {autoBackup ? `Running ${autoFrequency}.` : "Off"}
            </p>
          </div>
          <Switch id="auto-backup" checked={autoBackup} disabled={isSavingSchedule} onCheckedChange={(enabled) => {
            setAutoBackup(enabled)
            void saveAutoSchedule(enabled, true)
          }} />
        </div>

        {autoBackup ? (
          <div className="mt-4 space-y-3 border-t border-border/70 pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="auto-frequency">Frequency</Label>
                <Select
                  value={autoFrequency}
                  onValueChange={(v) => setAutoFrequency(v as "daily" | "weekly" | "monthly")}
                >
                  <SelectTrigger id="auto-frequency" className="w-[200px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly (recommended)</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" variant="outline" className="rounded-lg bg-card" onClick={() => void saveAutoSchedule()} disabled={isSavingSchedule}>
                <Save className="size-3.5" />
                Save schedule
              </Button>
              {autoSaveStatus ? (
                <span
                  className={
                    autoSaveStatus.startsWith("Not")
                      ? "text-xs text-destructive"
                      : "text-xs text-muted-foreground"
                  }
                >
                  {autoSaveStatus}
                </span>
              ) : null}
            </div>
            <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
              Automatic copies are stored privately.
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="Recent backups"
        description="Latest backup records for this workspace."
        bodyClassName="p-0"
      >
        {backups.length === 0 ? (
          <EmptyBlock
            icon={FileArchive}
            title="No backups yet"
            description="Create your first backup and it will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="pd-table">
              <thead>
                <tr>
                  <th>Backup</th>
                  <th>Created</th>
                  <th>Type</th>
                  <th className="text-right">Size</th>
                  <th className="text-right">Rows</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                          <FileJson className="size-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="max-w-[240px] truncate text-[12.5px] font-medium text-foreground">{b.label}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {KIND_TABLES[b.kind]?.join(", ")}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-[12.5px] text-muted-foreground">{formatDate(b.created_at)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <StatusPill tone="neutral">{b.format}</StatusPill>
                        <StatusPill tone={SOURCE_TONE[b.source]}>{b.source.replace(/-/g, " ")}</StatusPill>
                        {b.storage_kind === "storage" ? <StatusPill tone="info">object storage</StatusPill> : null}
                      </div>
                    </td>
                    <td className="text-right text-[12.5px] tabular text-muted-foreground">{formatSize(b.size_bytes)}</td>
                    <td className="text-right text-[12.5px] tabular text-muted-foreground">
                      {b.row_count.toLocaleString()}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" className="rounded-lg bg-card" onClick={() => restoreSavedBackup(b)} disabled={isImporting}>
                          <RefreshCw className={`size-3.5 ${isImporting ? "animate-spin" : ""}`} />
                          Restore
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-lg bg-card" onClick={() => downloadBackup(b)}>
                          <Download className="size-3.5" />
                          Download
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          aria-label={`Delete ${b.label}`}
                          onClick={() => deleteBackup(b.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="Included data"
        description="Full workspace records, documents and property images."
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {CSV_GROUPS.map((group) => (
            <div key={group.label} className="min-w-0 space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{group.label}</p>
              <div className="flex flex-wrap gap-1.5">
                {group.tables.map((table) => (
                  <a
                    key={table}
                    href={`/api/backup/csv/${table}`}
                    download
                    className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-background/60 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
                  >
                    {table.replace(/_/g, " ")}
                    <Download className="size-3 opacity-60" />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
