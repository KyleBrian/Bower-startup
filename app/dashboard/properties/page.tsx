"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Bath, Bed, Building2, MapPin, Plus, Search, Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/dashboard/page-header"
import { Panel } from "@/components/dashboard/panel"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import { StatusPill, statusTone } from "@/components/dashboard/status-pill"
import { SearchInput } from "@/components/search-input"
import { formatKenyaCurrency } from "@/lib/utils"
import { createClient } from "@/lib/supabase/client"

function propertyTone(status?: string | null) {
  return status === "maintenance" ? "warning" : statusTone(status)
}

/** Round a share for display without ever calling a non-zero share "0%". */
function shareLabel(part: number, total: number): string {
  if (total <= 0) return "—"
  if (part <= 0) return "0%"
  const percent = Math.round((part / total) * 100)
  return percent === 0 ? "less than 1%" : `${percent}%`
}

export default function PropertiesPage() {
  const [properties, setProperties] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")

  const filtered = query.trim()
    ? properties.filter((p) => {
        const q = query.toLowerCase()
        return (
          p.name?.toLowerCase().includes(q) ||
          p.address?.toLowerCase().includes(q) ||
          p.city?.toLowerCase().includes(q) ||
          p.county?.toLowerCase().includes(q) ||
          p.type?.toLowerCase().includes(q)
        )
      })
    : properties

  useEffect(() => {
    const fetchProperties = async () => {
      try {
        const supabase = createClient()
        // Pull cover photos too in a single round trip via the FK relationship.
        const { data, error } = await supabase
          .from("properties")
          .select("*, property_photos(file_url, is_cover, display_order)")
          .order("created_at", { ascending: false })

        if (error) throw error
        // Compute a cover_url per property (first is_cover=true, else first photo, else null)
        const withCover = (data || []).map((p: any) => {
          const photos = (p.property_photos || []) as any[]
          const cover = photos.find((ph) => ph.is_cover) || photos.sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))[0]
          return { ...p, cover_url: cover?.file_url || null }
        })
        setProperties(withCover)
      } catch (err: any) {
        console.error("[bower] fetch properties error", err)
        setError(err.message || "Failed to load properties")
      } finally {
        setLoading(false)
      }
    }

    fetchProperties()
  }, [])

  const rentFor = (property: any) => property.rent_amount ?? property.monthly_rent
  const total = properties.length
  const occupied = properties.filter((p) => p.status === "occupied").length
  const available = properties.filter((p) => p.status === "vacant" || p.status === "available").length
  const other = Math.max(0, total - occupied - available)
  const rentRoll = properties.reduce((sum, p) => sum + (Number(rentFor(p)) || 0), 0)
  const occupancyLabel = shareLabel(occupied, total)
  const segment = (count: number) => (total > 0 ? `${(count / total) * 100}%` : "0%")

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Portfolio"
        title="Properties"
        description="Every rental property you manage — location, status and rent in one list."
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="rounded-lg bg-card">
              <Link href="/dashboard/properties/map">
                <MapPin /> View map
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-lg">
              <Link href="/dashboard/properties/new">
                <Plus /> Add property
              </Link>
            </Button>
          </>
        }
      />

      {error ? (
        <div className="rounded-xl border border-destructive/25 bg-destructive/[0.05] px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {/* Lead band: rent roll is the focal figure; occupancy supports it. */}
      <section
        aria-label="Portfolio summary"
        className="grid gap-8 border-t-2 border-foreground/15 pt-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]"
      >
        {loading ? (
          <>
            <div>
              <div className="h-3 w-32 animate-pulse rounded-full bg-muted" />
              <div className="mt-4 h-10 w-64 max-w-full animate-pulse rounded-lg bg-muted" />
              <div className="mt-4 h-3 w-48 animate-pulse rounded-full bg-muted/70" />
            </div>
            <div className="space-y-4 lg:border-l lg:border-border/70 lg:pl-8">
              <div className="h-3 w-24 animate-pulse rounded-full bg-muted" />
              <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
              <div className="h-14 w-full animate-pulse rounded-lg bg-muted/60" />
            </div>
          </>
        ) : (
          <>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Monthly rent roll
              </p>
              <p className="mt-2 text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-none tracking-[-0.04em] text-foreground tabular">
                {formatKenyaCurrency(rentRoll)}
              </p>
              <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
                Across recorded rents · {total} propert{total === 1 ? "y" : "ies"} in the portfolio
              </p>
            </div>

            <div className="min-w-0 lg:border-l lg:border-border/70 lg:pl-8">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Occupancy
                </p>
                <p className="text-[13px] font-medium text-foreground tabular">{total > 0 ? `${occupancyLabel} occupied` : "No properties yet"}</p>
              </div>
              <div
                className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${occupied} occupied, ${available} vacant${other ? `, ${other} in other states` : ""} out of ${total} properties`}
              >
                <span className="h-full bg-primary" style={{ width: segment(occupied) }} />
                <span className="h-full bg-muted-foreground/25" style={{ width: segment(available) }} />
                <span className="h-full bg-warning/60" style={{ width: segment(other) }} />
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-4">
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    Occupied
                  </dt>
                  <dd className="mt-1.5 text-[20px] font-semibold leading-none text-foreground tabular">
                    {occupied}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    Vacant
                  </dt>
                  <dd className="mt-1.5 text-[20px] font-semibold leading-none text-foreground tabular">
                    {available}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    Properties
                  </dt>
                  <dd className="mt-1.5 text-[20px] font-semibold leading-none text-foreground tabular">
                    {total}
                  </dd>
                </div>
              </dl>
            </div>
          </>
        )}
      </section>

      {loading ? (
        <Panel bodyClassName="p-0">
          <div className="divide-y divide-border/60">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 px-5 py-4">
                <div className="size-10 shrink-0 animate-pulse rounded-xl bg-muted/70" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3 w-1/3 animate-pulse rounded-full bg-muted" />
                  <div className="h-2.5 w-1/4 animate-pulse rounded-full bg-muted/70" />
                </div>
                <div className="h-3 w-16 animate-pulse rounded-full bg-muted" />
              </div>
            ))}
          </div>
        </Panel>
      ) : total === 0 ? (
        <Panel bodyClassName="p-0">
          <EmptyBlock
            icon={Building2}
            title="No properties yet"
            description="Add your first rental property to track tenants, rent and maintenance in one place."
            actionHref="/dashboard/properties/new"
            actionLabel="Add your first property"
          />
        </Panel>
      ) : (
        <Panel
          title="All properties"
          description={`${filtered.length} of ${total} ${total === 1 ? "property" : "properties"} shown`}
          action={
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search name, address, city or type…"
              className="w-[260px] max-w-full"
            />
          }
          bodyClassName="p-0"
        >
          {filtered.length === 0 ? (
            <EmptyBlock
              icon={Search}
              title="No properties match"
              description={`Nothing matches “${query}”. Try a different name, address, city or type.`}
              action={
                <Button variant="outline" size="sm" className="mt-4 rounded-lg bg-card" onClick={() => setQuery("")}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="pd-table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th className="hidden md:table-cell">Type</th>
                    <th>Status</th>
                    <th className="hidden lg:table-cell">Layout</th>
                    <th className="text-right">Monthly rent</th>
                    <th className="hidden text-right sm:table-cell">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((property) => {
                    const rent = rentFor(property)
                    const size = property.size_sqft || property.square_feet
                    return (
                      <tr key={property.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            {property.cover_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={property.cover_url}
                                alt=""
                                className="size-9 shrink-0 rounded-lg border border-border/70 object-cover sm:size-10"
                                loading="lazy"
                              />
                            ) : (
                              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary sm:size-10">
                                <Building2 className="size-4" strokeWidth={1.9} />
                              </span>
                            )}
                            <div className="min-w-0">
                              <Link
                                href={`/dashboard/properties/${property.id}`}
                                className="block truncate text-[13.5px] font-medium text-foreground hover:text-primary"
                              >
                                {property.name}
                              </Link>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="size-3 shrink-0" />
                                <span className="max-w-[118px] truncate sm:max-w-[210px]">{property.address}</span>
                              </p>
                              {property.ownership_status !== "verified" ? <p className="mt-0.5 text-[11px] font-medium text-amber-600">Ownership details incomplete</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="hidden md:table-cell">
                          <span className="text-[13px] capitalize text-muted-foreground">
                            {property.type || property.property_type || "—"}
                          </span>
                        </td>
                        <td>
                          <StatusPill tone={propertyTone(property.status)} dot>
                            {property.status || "unknown"}
                          </StatusPill>
                        </td>
                        <td className="hidden lg:table-cell">
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            {property.bedrooms != null ? (
                              <span className="inline-flex items-center gap-1">
                                <Bed className="size-3" /> {property.bedrooms}
                              </span>
                            ) : null}
                            {property.bathrooms != null ? (
                              <span className="inline-flex items-center gap-1">
                                <Bath className="size-3" /> {property.bathrooms}
                              </span>
                            ) : null}
                            {size ? (
                              <span className="inline-flex items-center gap-1">
                                <Square className="size-3" /> {Number(size).toLocaleString()}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="text-right">
                          <span className="text-[13.5px] font-semibold tabular text-foreground">
                            {rent ? formatKenyaCurrency(rent) : "—"}
                          </span>
                        </td>
                        <td className="hidden text-right sm:table-cell">
                          <div className="flex items-center justify-end gap-1">
                            <Button asChild variant="ghost" size="sm" className="h-8 rounded-lg text-xs text-muted-foreground hover:text-primary">
                              <Link href={`/dashboard/properties/${property.id}`}>View</Link>
                            </Button>
                            <Button asChild variant="ghost" size="sm" className="h-8 rounded-lg text-xs text-muted-foreground hover:text-primary">
                              <Link href={`/dashboard/properties/${property.id}/edit`}>Edit</Link>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
