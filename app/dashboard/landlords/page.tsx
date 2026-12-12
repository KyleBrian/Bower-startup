"use client"

import { useEffect, useMemo, useState } from "react"
import { Handshake, Loader2, Users } from "lucide-react"
import { PageHeader } from "@/components/dashboard/page-header"
import { Panel } from "@/components/dashboard/panel"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import { SearchInput } from "@/components/search-input"
import { createClient } from "@/lib/supabase/client"

type LandlordRow = {
  id: string
  name: string
  role: string
  email: string | null
  phone: string | null
  propertyName: string | null
  ownership: number | null
  source: "property" | "company"
}

export default function LandlordsPage() {
  const [rows, setRows] = useState<LandlordRow[]>([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [migrationPending, setMigrationPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const supabase = createClient()

    Promise.all([
      supabase.from("property_party_roles").select("id, role, ownership_percentage, contact:contacts(id, name, email, phone), property:properties(id, name, company_id)").eq("role", "owner"),
      supabase.from("managed_landlords").select("id, name, contact_email, contact_phone, status, contact:contacts(name, email, phone), properties:managed_landlord_properties(ownership_percentage, property:properties(id, name))"),
    ]).then(([relationships, managed]) => {
      if (!active) return
      const next: LandlordRow[] = []

      if (!relationships.error) {
        for (const item of relationships.data ?? []) {
          const contact = Array.isArray(item.contact) ? item.contact[0] : item.contact
          const property = Array.isArray(item.property) ? item.property[0] : item.property
          if (!contact || property?.company_id) continue
          next.push({
            id: item.id,
            name: contact.name || "Unnamed contact",
            role: item.role,
            email: contact.email,
            phone: contact.phone,
            propertyName: property?.name || null,
            ownership: item.ownership_percentage,
            source: "property",
          })
        }
      } else if (relationships.error.code === "42P01" || relationships.error.code === "PGRST205") {
        setMigrationPending(true)
      } else {
        setError(relationships.error.message)
      }

      if (!managed.error) {
        for (const item of managed.data ?? []) {
          next.push({
            id: item.id,
            name: (Array.isArray(item.contact) ? item.contact[0] : item.contact)?.name || item.name,
            role: "Company-managed legal owner",
            email: (Array.isArray(item.contact) ? item.contact[0] : item.contact)?.email || item.contact_email,
            phone: (Array.isArray(item.contact) ? item.contact[0] : item.contact)?.phone || item.contact_phone,
            propertyName: (item.properties ?? []).map((link: any) => { const linkedProperty = Array.isArray(link.property) ? link.property[0] : link.property; return linkedProperty ? `${linkedProperty.name} (${link.ownership_percentage}%)` : null }).filter(Boolean).join(", ") || null,
            ownership: null,
            source: "company",
          })
        }
      } else if (managed.error.code !== "42P01" && managed.error.code !== "PGRST205") {
        setError(managed.error.message)
      }

      setRows(next.sort((a, b) => a.name.localeCompare(b.name)))
      setLoading(false)
    })

    return () => { active = false }
  }, [])

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value) return rows
    return rows.filter((row) => [row.name, row.role, row.email, row.phone, row.propertyName].some((part) => part?.toLowerCase().includes(value)))
  }, [rows, query])

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="People & relationships"
        title="Landlords"
        description="A single directory for property owners and landlords managed by your company, connected to their properties and teams."
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border/80 bg-card p-4">
          <p className="text-sm text-muted-foreground">Landlord and property relationships</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{rows.length}</p>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4">
          <p className="text-sm text-muted-foreground">Distinct property contacts</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{new Set(rows.filter((row) => row.source === "property").map((row) => row.name)).size}</p>
        </div>
      </div>

      {migrationPending ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-muted-foreground">
          Property-linked legal owners and company-managed landlord portfolios are shown together here. If a company-managed owner is missing a property link, review its ownership record before assigning work.
        </div>
      ) : null}
      {error ? <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">Could not load all landlord records: {error}</div> : null}

      <div className="flex items-center justify-between gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search landlords, properties, email or phone…" className="w-full sm:max-w-md" />
        <span className="shrink-0 text-xs text-muted-foreground">{filtered.length} records</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-14 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading landlord directory
        </div>
      ) : filtered.length === 0 ? (
        <Panel bodyClassName="p-0">
          <EmptyBlock
            icon={Handshake}
            title="No landlord relationships yet"
            description="Add a landlord or owner while creating a property. Company-managed landlords will also appear here when your company has onboarded them."
          />
        </Panel>
      ) : (
        <Panel bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="pd-table">
              <thead><tr><th>Landlord / Contact</th><th>Relationship</th><th>Property / Portfolio</th><th className="hidden md:table-cell">Email</th><th className="hidden lg:table-cell">Phone</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={`${row.source}-${row.id}`}>
                    <td><div className="flex items-center gap-2.5"><span className="grid size-8 place-items-center rounded-full bg-secondary text-primary"><Users className="size-4" /></span><span className="font-medium text-foreground">{row.name}</span></div></td>
                    <td className="capitalize">{row.role}{row.ownership !== null ? ` · ${row.ownership}%` : ""}</td>
                    <td>{row.propertyName || "—"}</td>
                    <td className="hidden md:table-cell">{row.email ? <a className="text-muted-foreground hover:text-primary" href={`mailto:${row.email}`}>{row.email}</a> : "—"}</td>
                    <td className="hidden lg:table-cell">{row.phone ? <a className="text-muted-foreground hover:text-primary" href={`tel:${row.phone}`}>{row.phone}</a> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}
