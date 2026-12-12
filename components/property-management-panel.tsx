"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { AlertCircle, Building2, Loader2, Plus, Users } from "lucide-react"

const SERVICES = [
  ["leasing", "Leasing"],
  ["rent_collection", "Rent collection"],
  ["tenant_relations", "Tenant relations"],
  ["maintenance", "Maintenance"],
  ["inspections", "Inspections"],
  ["accounting", "Accounting"],
  ["compliance", "Compliance"],
  ["marketing", "Marketing"],
  ["renewals", "Renewals"],
  ["reporting", "Reporting"],
] as const

type Unit = {
  id: string
  unit_code: string
  name: string | null
  unit_type: string
  floor_label: string | null
  rent_amount: number | null
  status: string
}

type Workspace = {
  id: string
  name: string
  role: string
  members: { id: string; name: string; email: string; role: string }[]
}

type Arrangement = {
  id: string
  company_id: string
  company?: { name?: string } | null
  unit_id: string | null
  unit?: { unit_code?: string; name?: string } | null
  agreement_reference: string | null
  service_scope: string[]
  fee_model: string
  fee_percentage: number | null
  fixed_fee_amount: number | null
  per_unit_fee_amount: number | null
  currency: string
  billing_frequency: string
  effective_from: string
  effective_to: string | null
  status: string
  lead_member_id: string | null
  assigned_member_id: string | null
  notes: string | null
}

const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
const labelClass = "mb-1.5 block text-xs font-medium text-muted-foreground"

async function readJson(response: Response) {
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error || payload?.message || "The request could not be completed")
  return payload
}

export function PropertyManagementPanel({ propertyId }: { propertyId: string }) {
  const [units, setUnits] = useState<Unit[]>([])
  const [agreements, setAgreements] = useState<Arrangement[]>([])
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [loading, setLoading] = useState(true)
  const [savingUnit, setSavingUnit] = useState(false)
  const [savingAgreement, setSavingAgreement] = useState(false)
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null)
  const [editingAgreementId, setEditingAgreementId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [unitForm, setUnitForm] = useState({
    unit_code: "", name: "", unit_type: "residential", floor_label: "",
    bedrooms: "", bathrooms: "", area_sqft: "", rent_amount: "",
    deposit_amount: "", status: "vacant", notes: "",
  })
  const [agreementForm, setAgreementForm] = useState({
    company_id: "", unit_id: "", agreement_reference: "", service_scope: [] as string[],
    fee_model: "none", fee_percentage: "", fixed_fee_amount: "", per_unit_fee_amount: "",
    currency: "KES", billing_frequency: "monthly",
    effective_from: new Date().toISOString().slice(0, 10), effective_to: "",
    status: "pending", lead_member_id: "", assigned_member_id: "", notes: "",
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [unitResponse, agreementResponse, workspaceResponse] = await Promise.all([
        fetch(`/api/properties/${propertyId}/units`, { cache: "no-store" }),
        fetch(`/api/properties/${propertyId}/management-arrangements`, { cache: "no-store" }),
        fetch("/api/company/contexts", { cache: "no-store" }),
      ])
      const [unitData, agreementData, workspaceData] = await Promise.all([
        readJson(unitResponse), readJson(agreementResponse), readJson(workspaceResponse),
      ])
      setUnits(Array.isArray(unitData) ? unitData : [])
      setAgreements(Array.isArray(agreementData) ? agreementData : [])
      setWorkspaces(Array.isArray(workspaceData?.workspaces) ? workspaceData.workspaces : [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load property management data")
    } finally {
      setLoading(false)
    }
  }, [propertyId])

  useEffect(() => { void load() }, [load])

  const eligibleWorkspaces = useMemo(
    () => workspaces.filter((workspace) => ["admin", "manager"].includes(workspace.role)),
    [workspaces],
  )
  const selectedWorkspace = eligibleWorkspaces.find((workspace) => workspace.id === agreementForm.company_id)

  const submitUnit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSavingUnit(true)
    setError(null)
    setNotice(null)
    try {
      const unitUrl = editingUnitId ? `/api/properties/${propertyId}/units/${editingUnitId}` : `/api/properties/${propertyId}/units`
      const response = await fetch(unitUrl, {
        method: editingUnitId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(unitForm),
      })
      await readJson(response)
      setUnitForm({ unit_code: "", name: "", unit_type: "residential", floor_label: "", bedrooms: "", bathrooms: "", area_sqft: "", rent_amount: "", deposit_amount: "", status: "vacant", notes: "" })
      setNotice(editingUnitId ? "Unit updated." : "Unit created.")
      setEditingUnitId(null)
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create unit")
    } finally {
      setSavingUnit(false)
    }
  }

  const updateUnitStatus = async (unit: Unit, status: string) => {
    setError(null)
    setNotice(null)
    try {
      const response = await fetch(`/api/properties/${propertyId}/units/${unit.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      await readJson(response)
      setNotice(`Unit ${unit.unit_code} updated.`)
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update unit")
    }
  }

  const submitAgreement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSavingAgreement(true)
    setError(null)
    setNotice(null)
    try {
      const agreementUrl = editingAgreementId ? `/api/properties/${propertyId}/management-arrangements/${editingAgreementId}` : `/api/properties/${propertyId}/management-arrangements`
      const response = await fetch(agreementUrl, {
        method: editingAgreementId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...agreementForm,
          unit_id: agreementForm.unit_id || null,
          effective_to: agreementForm.effective_to || null,
          lead_member_id: agreementForm.lead_member_id || null,
          assigned_member_id: agreementForm.assigned_member_id || null,
          fee_percentage: agreementForm.fee_percentage || null,
          fixed_fee_amount: agreementForm.fixed_fee_amount || null,
          per_unit_fee_amount: agreementForm.per_unit_fee_amount || null,
        }),
      })
      await readJson(response)
      setAgreementForm((previous) => ({
        ...previous,
        agreement_reference: "",
        service_scope: [],
        fee_model: "none",
        fee_percentage: "",
        fixed_fee_amount: "",
        per_unit_fee_amount: "",
        effective_to: "",
        status: "pending",
        lead_member_id: "",
        assigned_member_id: "",
        notes: "",
      }))
      setNotice(editingAgreementId ? "Management agreement updated." : "Management agreement recorded.")
      setEditingAgreementId(null)
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create management agreement")
    } finally {
      setSavingAgreement(false)
    }
  }

  const terminateAgreement = async (agreement: Arrangement) => {
    if (!window.confirm("Terminate this management agreement? Historical records and the agreement record will be retained.")) return
    setError(null)
    setNotice(null)
    try {
      const response = await fetch(`/api/properties/${propertyId}/management-arrangements/${agreement.id}`, { method: "DELETE" })
      await readJson(response)
      setNotice("Agreement terminated. Historical records were retained.")
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not terminate agreement")
    }
  }

  const editUnit = (unit: Unit) => {
    setEditingUnitId(unit.id)
    setUnitForm({
      unit_code: unit.unit_code,
      name: unit.name || "",
      unit_type: unit.unit_type,
      floor_label: unit.floor_label || "",
      bedrooms: (unit as any).bedrooms?.toString() || "",
      bathrooms: (unit as any).bathrooms?.toString() || "",
      area_sqft: (unit as any).area_sqft?.toString() || "",
      rent_amount: unit.rent_amount?.toString() || "",
      deposit_amount: (unit as any).deposit_amount?.toString() || "",
      status: unit.status,
      notes: (unit as any).notes || "",
    })
    setNotice(null)
    setError(null)
  }

  const editAgreement = (agreement: Arrangement) => {
    setEditingAgreementId(agreement.id)
    setAgreementForm({
      company_id: agreement.company_id,
      unit_id: agreement.unit_id || "",
      agreement_reference: agreement.agreement_reference || "",
      service_scope: agreement.service_scope || [],
      fee_model: agreement.fee_model,
      fee_percentage: agreement.fee_percentage?.toString() || "",
      fixed_fee_amount: agreement.fixed_fee_amount?.toString() || "",
      per_unit_fee_amount: agreement.per_unit_fee_amount?.toString() || "",
      currency: agreement.currency || "KES",
      billing_frequency: agreement.billing_frequency,
      effective_from: agreement.effective_from,
      effective_to: agreement.effective_to || "",
      status: agreement.status,
      lead_member_id: agreement.lead_member_id || "",
      assigned_member_id: agreement.assigned_member_id || "",
      notes: agreement.notes || "",
    })
    setNotice(null)
    setError(null)
  }

  const toggleService = (service: string) => {
    setAgreementForm((previous) => ({
      ...previous,
      service_scope: previous.service_scope.includes(service)
        ? previous.service_scope.filter((item) => item !== service)
        : [...previous.service_scope, service],
    }))
  }

  const feeDescription = (agreement: Arrangement) => {
    if (agreement.fee_model === "percentage") return `${agreement.fee_percentage}% rate`
    if (agreement.fee_model === "fixed") return `${agreement.currency} ${agreement.fixed_fee_amount} · ${agreement.billing_frequency}`
    if (agreement.fee_model === "hybrid") return `${agreement.fee_percentage}% + ${agreement.currency} ${agreement.fixed_fee_amount} · ${agreement.billing_frequency}`
    if (agreement.fee_model === "per_unit") return `${agreement.currency} ${agreement.per_unit_fee_amount} per unit · ${agreement.billing_frequency}`
    return "No management fee recorded"
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Units & management agreements</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Keep each lettable unit separate and record each agency's contractual property, unit and service scope, dates and fee terms.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted">Refresh</button>
      </div>

      {error ? <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div> : null}
      {notice ? <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-sm text-emerald-700">{notice}</p> : null}

      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Building2 className="size-4 text-primary" />
          <h3 className="font-semibold text-foreground">Property units</h3>
          <span className="ml-auto text-xs text-muted-foreground">{units.length} records</span>
        </div>
        <div className="p-4">
          {loading ? <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading units…</div> : units.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted-foreground"><tr><th className="pb-2 pr-4">Unit</th><th className="pb-2 pr-4">Type</th><th className="pb-2 pr-4">Rent</th><th className="pb-2 pr-4">Status</th><th className="pb-2">Action</th></tr></thead>
                <tbody>
                  {units.map((unit) => <tr key={unit.id} className="border-t border-border/70">
                    <td className="py-3 pr-4"><div className="font-medium text-foreground">{unit.unit_code}</div><div className="text-xs text-muted-foreground">{unit.name || unit.floor_label || "—"}</div></td>
                    <td className="py-3 pr-4 capitalize">{unit.unit_type}</td>
                    <td className="py-3 pr-4 tabular-nums">{unit.rent_amount == null ? "—" : `KES ${Number(unit.rent_amount).toLocaleString()}`}</td>
                    <td className="py-3 pr-4"><span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{unit.status}</span></td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-3">
                        <button type="button" onClick={() => editUnit(unit)} className="text-xs font-medium text-primary underline-offset-2 hover:underline">Edit</button>
                        {unit.status === "inactive" ? <span className="text-xs text-muted-foreground">Retired</span> : <button type="button" onClick={() => void updateUnitStatus(unit, "inactive")} className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">Retire</button>}
                      </div>
                    </td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          ) : <p className="py-5 text-sm text-muted-foreground">No unit records yet. Add the separately rentable or occupiable units for this property.</p>}

          <details open={Boolean(editingUnitId)} className="mt-4 rounded-lg border border-dashed border-border p-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-primary"><Plus className="size-4" />{editingUnitId ? "Edit unit" : "Add a unit"}</summary>
            <form onSubmit={submitUnit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label><span className={labelClass}>Unit code *</span><input required maxLength={80} className={inputClass} value={unitForm.unit_code} onChange={(e) => setUnitForm({ ...unitForm, unit_code: e.target.value })} placeholder="A-01" /></label>
              <label><span className={labelClass}>Display name</span><input className={inputClass} value={unitForm.name} onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="Ground floor apartment" /></label>
              <label><span className={labelClass}>Unit type</span><select className={inputClass} value={unitForm.unit_type} onChange={(e) => setUnitForm({ ...unitForm, unit_type: e.target.value })}>{["residential","commercial","office","retail","industrial","parking","storage","other"].map((value) => <option key={value} value={value}>{value.replace("_"," ")}</option>)}</select></label>
              <label><span className={labelClass}>Floor / level</span><input className={inputClass} value={unitForm.floor_label} onChange={(e) => setUnitForm({ ...unitForm, floor_label: e.target.value })} placeholder="Ground floor" /></label>
              <label><span className={labelClass}>Bedrooms</span><input type="number" min="0" step="1" className={inputClass} value={unitForm.bedrooms} onChange={(e) => setUnitForm({ ...unitForm, bedrooms: e.target.value })} /></label>
              <label><span className={labelClass}>Bathrooms</span><input type="number" min="0" step="0.5" className={inputClass} value={unitForm.bathrooms} onChange={(e) => setUnitForm({ ...unitForm, bathrooms: e.target.value })} /></label>
              <label><span className={labelClass}>Area (sq ft)</span><input type="number" min="0" step="0.01" className={inputClass} value={unitForm.area_sqft} onChange={(e) => setUnitForm({ ...unitForm, area_sqft: e.target.value })} /></label>
              <label><span className={labelClass}>Monthly rent (KES)</span><input type="number" min="0" step="0.01" className={inputClass} value={unitForm.rent_amount} onChange={(e) => setUnitForm({ ...unitForm, rent_amount: e.target.value })} /></label>
              <label><span className={labelClass}>Deposit (KES)</span><input type="number" min="0" step="0.01" className={inputClass} value={unitForm.deposit_amount} onChange={(e) => setUnitForm({ ...unitForm, deposit_amount: e.target.value })} /></label>
              <label><span className={labelClass}>Initial status</span><select className={inputClass} value={unitForm.status} onChange={(e) => setUnitForm({ ...unitForm, status: e.target.value })}><option value="vacant">Vacant</option><option value="occupied">Occupied</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option></select></label>
              <label className="sm:col-span-2 lg:col-span-3"><span className={labelClass}>Notes</span><input className={inputClass} value={unitForm.notes} onChange={(e) => setUnitForm({ ...unitForm, notes: e.target.value })} /></label>
              <div className="sm:col-span-2 lg:col-span-3"><button disabled={savingUnit} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">{savingUnit ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{editingUnitId ? "Update unit" : "Save unit"}</button><button type="button" onClick={() => { setEditingUnitId(null); setUnitForm({ unit_code: "", name: "", unit_type: "residential", floor_label: "", bedrooms: "", bathrooms: "", area_sqft: "", rent_amount: "", deposit_amount: "", status: "vacant", notes: "" }) }} className="ml-3 text-xs text-muted-foreground">Cancel</button></div>
            </form>
          </details>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Users className="size-4 text-primary" />
          <h3 className="font-semibold text-foreground">Management agreements</h3>
          <span className="ml-auto text-xs text-muted-foreground">{agreements.length} records</span>
        </div>
        <div className="space-y-3 p-4">
          {loading ? <div className="py-6 text-sm text-muted-foreground">Loading agreements…</div> : agreements.length ? agreements.map((agreement) => (
            <article key={agreement.id} className="rounded-lg border border-border/80 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-foreground">{agreement.company?.name || "Management company"}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{agreement.agreement_reference || "No agreement reference"} · {agreement.unit?.unit_code || "Entire property"}</p>
                </div>
                <span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{agreement.status}</span>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                <p><strong className="text-foreground">Services:</strong> {agreement.service_scope.length ? agreement.service_scope.map((s) => s.replace("_"," ")).join(", ") : "All services"}</p>
                <p><strong className="text-foreground">Fee:</strong> {feeDescription(agreement)}</p>
                <p><strong className="text-foreground">Term:</strong> {agreement.effective_from}{agreement.effective_to ? ` to ${agreement.effective_to}` : " · open-ended"}</p>
              </div>
              {agreement.status === "active" || agreement.status === "pending" || agreement.status === "paused" ? <div className="mt-3 flex justify-end gap-4">
                {eligibleWorkspaces.some((workspace) => workspace.id === agreement.company_id) ? <button type="button" onClick={() => editAgreement(agreement)} className="text-xs font-medium text-primary underline-offset-2 hover:underline">Edit agreement</button> : null}
                {eligibleWorkspaces.some((workspace) => workspace.id === agreement.company_id) ? <button type="button" onClick={() => void terminateAgreement(agreement)} className="text-xs font-medium text-destructive underline-offset-2 hover:underline">Terminate agreement</button> : null}
              </div> : null}
            </article>
          )) : <p className="py-5 text-sm text-muted-foreground">No management agreements are recorded. A company assignment on the property is not a substitute for a signed, scoped agreement.</p>}

          <details open={Boolean(editingAgreementId)} className="rounded-lg border border-dashed border-border p-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-primary"><Plus className="size-4" />{editingAgreementId ? "Edit management agreement" : "Record a management agreement"}</summary>
            <form onSubmit={submitAgreement} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label><span className={labelClass}>Management company *</span><select required className={inputClass} value={agreementForm.company_id} onChange={(e) => setAgreementForm({ ...agreementForm, company_id: e.target.value, lead_member_id: "", assigned_member_id: "" })}><option value="">Select a company</option>{eligibleWorkspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>
                <label><span className={labelClass}>Scope unit</span><select className={inputClass} value={agreementForm.unit_id} onChange={(e) => setAgreementForm({ ...agreementForm, unit_id: e.target.value })}><option value="">Entire property</option>{units.filter((unit) => unit.status !== "inactive").map((unit) => <option key={unit.id} value={unit.id}>{unit.unit_code}{unit.name ? ` · ${unit.name}` : ""}</option>)}</select></label>
                <label><span className={labelClass}>Agreement reference</span><input className={inputClass} value={agreementForm.agreement_reference} onChange={(e) => setAgreementForm({ ...agreementForm, agreement_reference: e.target.value })} placeholder="MGT-2026-001" /></label>
              </div>

              <fieldset className="rounded-lg border border-border p-3">
                <legend className="px-1 text-xs font-semibold text-foreground">Service scope</legend>
                <p className="mb-3 text-xs text-muted-foreground">Select the services this company is authorised to handle. Leave all unchecked for a full-service agreement.</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {SERVICES.map(([value,label]) => <label key={value} className="flex items-center gap-2 text-xs text-foreground"><input type="checkbox" checked={agreementForm.service_scope.includes(value)} onChange={() => toggleService(value)} className="size-4 rounded border-input" />{label}</label>)}
                </div>
              </fieldset>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label><span className={labelClass}>Fee model *</span><select className={inputClass} value={agreementForm.fee_model} onChange={(e) => setAgreementForm({ ...agreementForm, fee_model: e.target.value })}><option value="none">No fee recorded</option><option value="percentage">Percentage fee</option><option value="fixed">Fixed fee</option><option value="hybrid">Percentage + fixed</option><option value="per_unit">Per unit</option></select></label>
                {(agreementForm.fee_model === "percentage" || agreementForm.fee_model === "hybrid") ? <label><span className={labelClass}>Fee percentage *</span><input required type="number" min="0.01" max="100" step="0.01" className={inputClass} value={agreementForm.fee_percentage} onChange={(e) => setAgreementForm({ ...agreementForm, fee_percentage: e.target.value })} /></label> : null}
                {(agreementForm.fee_model === "fixed" || agreementForm.fee_model === "hybrid") ? <label><span className={labelClass}>Fixed fee *</span><input required type="number" min="0.01" step="0.01" className={inputClass} value={agreementForm.fixed_fee_amount} onChange={(e) => setAgreementForm({ ...agreementForm, fixed_fee_amount: e.target.value })} /></label> : null}
                {agreementForm.fee_model === "per_unit" ? <label><span className={labelClass}>Fee per unit *</span><input required type="number" min="0.01" step="0.01" className={inputClass} value={agreementForm.per_unit_fee_amount} onChange={(e) => setAgreementForm({ ...agreementForm, per_unit_fee_amount: e.target.value })} /></label> : null}
                <label><span className={labelClass}>Currency</span><input maxLength={3} className={inputClass} value={agreementForm.currency} onChange={(e) => setAgreementForm({ ...agreementForm, currency: e.target.value.toUpperCase() })} /></label>
                <label><span className={labelClass}>Billing frequency</span><select className={inputClass} value={agreementForm.billing_frequency} onChange={(e) => setAgreementForm({ ...agreementForm, billing_frequency: e.target.value })}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annually">Annually</option><option value="one_off">One-off</option></select></label>
                <label><span className={labelClass}>Effective from *</span><input required type="date" className={inputClass} value={agreementForm.effective_from} onChange={(e) => setAgreementForm({ ...agreementForm, effective_from: e.target.value })} /></label>
                <label><span className={labelClass}>Effective to</span><input type="date" className={inputClass} value={agreementForm.effective_to} onChange={(e) => setAgreementForm({ ...agreementForm, effective_to: e.target.value })} /></label>
                <label><span className={labelClass}>Initial status</span><select className={inputClass} value={agreementForm.status} onChange={(e) => setAgreementForm({ ...agreementForm, status: e.target.value })}><option value="pending">Pending</option><option value="active">Active</option><option value="paused">Paused</option></select></label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className={labelClass}>Lead manager</span><select className={inputClass} value={agreementForm.lead_member_id} onChange={(e) => setAgreementForm({ ...agreementForm, lead_member_id: e.target.value })}><option value="">Not assigned</option>{(selectedWorkspace?.members || []).map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role}</option>)}</select></label>
                <label><span className={labelClass}>Operational assignee</span><select className={inputClass} value={agreementForm.assigned_member_id} onChange={(e) => setAgreementForm({ ...agreementForm, assigned_member_id: e.target.value })}><option value="">Not assigned</option>{(selectedWorkspace?.members || []).map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role}</option>)}</select></label>
              </div>
              <label className="block"><span className={labelClass}>Agreement notes</span><textarea rows={3} className="w-full rounded-lg border border-input bg-background p-3 text-sm text-foreground outline-none focus:border-primary" value={agreementForm.notes} onChange={(e) => setAgreementForm({ ...agreementForm, notes: e.target.value })} /></label>
              <button disabled={savingAgreement || !agreementForm.company_id} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">{savingAgreement ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{editingAgreementId ? "Update management agreement" : "Save management agreement"}</button>{editingAgreementId ? <button type="button" onClick={() => setEditingAgreementId(null)} className="ml-3 text-xs text-muted-foreground">Cancel</button> : null}
              {eligibleWorkspaces.length === 0 ? <p className="text-xs text-muted-foreground">You need administrator or manager access to a company workspace before recording an agency agreement.</p> : null}
            </form>
          </details>
        </div>
      </div>
    </section>
  )
}
