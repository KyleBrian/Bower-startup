"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  CircleDollarSign,
  FileText,
  Plus,
  Users,
  Wrench,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/dashboard/page-header"
import { Panel } from "@/components/dashboard/panel"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import { PulseStrip, type PulseMetric } from "@/components/dashboard/pulse-strip"
import { WorkQueue, type QueueItem } from "@/components/dashboard/work-queue"
import { CashflowLedger } from "@/components/dashboard/cashflow-ledger"
import { PortfolioRail } from "@/components/dashboard/portfolio-rail"
import type { LeaseAlert } from "@/components/dashboard-widgets"
import { formatKenyaCurrency } from "@/lib/utils"
import { cn } from "@/lib/utils"

const ActivityFeed = dynamic(
  () => import("@/components/dashboard-widgets").then((module) => module.ActivityFeed),
  {
    ssr: false,
    loading: () => (
      <section aria-label="Loading recent activity" className="space-y-3 py-3">
        <div className="h-4 w-32 animate-pulse rounded bg-muted/60" />
        <div className="h-12 animate-pulse rounded-lg bg-muted/40" />
        <div className="h-12 animate-pulse rounded-lg bg-muted/40" />
      </section>
    ),
  },
)

interface Insights {
  periodLabel: string
  comparatives: { previousMonth: string; changePct: number }
  cashflow: {
    due: number
    collected: number
    outstanding: number
    expenses: number
    net: number
    collectRate: number
  }
  trend: Array<{ month: string; label: string; due: number; income: number; expense: number; rate: number }>
  attention: {
    overdue: { amount: number; tenants: number; oldestDueDays: number }
    leasesExpiring: number
    documentsExpiring: number
    urgentWorkOrders: number
  }
  expensesByCategory: Array<{ name: string; value: number }>
  occupancy: { rate: number; occupied: number; vacant: number; maintenance: number; total: number }
  maintenance: { urgent: number; high: number; medium: number; low: number; active: number; completed: number }
  portfolio: { properties: number; activeTenants: number; documents: number; recurringExpenses: number }
}

/**
 * The dashboard.
 *
 * Structure, not decoration, is what this page is about. It used to be a
 * stack of twelve boxes — four stat cards, four attention tiles, four
 * portfolio tiles, two donut charts and three more panels — which put twelve
 * equal objects in front of someone before telling them anything.
 *
 * It is now an operating console with three surfaces:
 *
 *   1. the pulse  — one ruled strip of five numbers, read across;
 *   2. the queue  — the work that is waiting, ordered by what it costs;
 *   3. the rail  — portfolio, service and activity, the context around it.
 *
 * The full six-month chart lives in Reports. A dashboard is a decision
 * surface; if it is also an exploration surface, neither job gets done.
 */
export default function DashboardPage() {
  const [data, setData] = useState<Insights | null>(null)
  const [leases, setLeases] = useState<LeaseAlert[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/dashboard/insights")
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 401) return null
          const payload = await res.json().catch(() => ({}))
          throw new Error(payload.error || "Could not load your dashboard")
        }
        return res.json()
      })
      .then((payload) => {
        if (!cancelled && payload) setData(payload)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The lease feed is a second request because it is a second question —
  // "whose lease ends next?" — and answering it lets the queue name a person
  // instead of counting them.
  useEffect(() => {
    let cancelled = false
    fetch("/api/dashboard/leases")
      .then(async (res) => {
        if (!res.ok) return []
        return res.json()
      })
      .then((rows: LeaseAlert[]) => {
        if (!cancelled) setLeases(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {
        if (!cancelled) setLeases([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const emptyPortfolio = !loading && data && data.portfolio.properties === 0

  const pulse: PulseMetric[] = data
    ? [
        {
          label: "Collected",
          value: formatKenyaCurrency(data.cashflow.collected),
          href: "/dashboard/finances",
          delta: {
            value: `${data.comparatives.changePct >= 0 ? "+" : ""}${data.comparatives.changePct}%`,
            tone: data.comparatives.changePct >= 0 ? "good" : "bad",
          },
          hint: `vs ${data.comparatives.previousMonth}`,
        },
        {
          label: "Outstanding",
          value: formatKenyaCurrency(data.cashflow.outstanding),
          href: "/dashboard/finances",
          delta: {
            value: `${data.cashflow.collectRate}%`,
            tone: data.cashflow.collectRate >= 90 ? "good" : "flat",
          },
          hint: "of rent due collected",
        },
        {
          label: "Net position",
          value: formatKenyaCurrency(data.cashflow.net),
          href: "/dashboard/finances",
          delta: {
            value: data.cashflow.net >= 0 ? "In profit" : "At a loss",
            tone: data.cashflow.net >= 0 ? "good" : "bad",
          },
          hint: "after costs",
        },
        {
          label: "Occupancy",
          value: `${data.occupancy.rate}%`,
          href: "/dashboard/properties",
          hint: `${data.occupancy.occupied} of ${data.occupancy.total} occupied`,
        },
        {
          label: "Work orders",
          value: data.maintenance.active,
          href: "/dashboard/maintenance",
          delta:
            data.maintenance.urgent > 0
              ? { value: `${data.maintenance.urgent} urgent`, tone: "bad" }
              : undefined,
          hint: data.maintenance.urgent > 0 ? "same-day" : "nothing urgent",
        },
        {
          label: "Properties",
          value: data.portfolio.properties,
          href: "/dashboard/properties",
          hint: `${data.portfolio.activeTenants} active tenants`,
        },
      ]
    : []

  const queue: QueueItem[] = []
  if (data) {
    const { overdue, urgentWorkOrders, documentsExpiring, leasesExpiring } = data.attention

    if (overdue.amount > 0) {
      queue.push({
        id: "overdue-rent",
        title: "Overdue rent",
        meta: `${overdue.tenants} tenant${overdue.tenants === 1 ? "" : "s"} · oldest ${overdue.oldestDueDays} days`,
        value: formatKenyaCurrency(overdue.amount),
        valueLabel: "at stake",
        icon: CircleDollarSign,
        href: "/dashboard/finances",
        severity: "urgent",
      })
    }

    if (urgentWorkOrders > 0) {
      queue.push({
        id: "urgent-work",
        title: "Urgent work orders",
        meta: "Same-day response required",
        value: String(urgentWorkOrders),
        valueLabel: "open",
        icon: Wrench,
        href: "/dashboard/maintenance",
        severity: "urgent",
      })
    }

    const expiring = (leases ?? []).filter(
      (lease) => lease.severity === "expired" || lease.severity === "critical" || lease.severity === "warning",
    )
    expiring.slice(0, 2).forEach((lease) => {
      queue.push({
        id: `lease-${lease.tenant_id}`,
        title: lease.tenant_name,
        meta: `${lease.property_name} · lease ends in ${Math.abs(lease.days_until_expiry)} days`,
        value: lease.severity === "expired" ? "Ended" : `${lease.days_until_expiry}d`,
        valueLabel: lease.severity === "expired" ? "renew?" : "left",
        icon: CalendarClock,
        href: lease.property_id ? `/dashboard/properties/${lease.property_id}` : "/dashboard/tenants",
        severity: lease.severity === "expired" || lease.severity === "critical" ? "urgent" : "soon",
      })
    })

    if (!expiring.length && leasesExpiring > 0) {
      queue.push({
        id: "leases-expiring",
        title: "Leases ending",
        meta: "Within 60 days",
        value: String(leasesExpiring),
        valueLabel: "tenancies",
        icon: CalendarClock,
        href: "/dashboard/tenants",
        severity: "soon",
      })
    }

    if (documentsExpiring > 0) {
      queue.push({
        id: "documents-expiring",
        title: "Documents expiring",
        meta: "Within 45 days",
        value: String(documentsExpiring),
        valueLabel: "documents",
        icon: FileText,
        href: "/dashboard/documents",
        severity: "soon",
      })
    }
  }

  const serviceRows = data
    ? [
        { label: "Urgent", value: data.maintenance.urgent, note: "same-day response", tone: "bg-destructive" },
        { label: "High", value: data.maintenance.high, note: "within 48 hours", tone: "bg-warning" },
        { label: "Medium", value: data.maintenance.medium, note: "this week", tone: "bg-chart-3" },
        { label: "Low", value: data.maintenance.low, note: "scheduled", tone: "bg-muted-foreground/35" },
      ]
    : []
  const servicePeak = Math.max(...serviceRows.map((row) => row.value), 1)

  return (
    <div className="dashboard-page-enter space-y-6">
      <PageHeader
        eyebrow={data?.periodLabel ? `Workspace · ${data.periodLabel}` : "Workspace"}
        title="Overview"
        description="Rent, occupancy and service delivery — one clear view of your portfolio."
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="rounded-lg bg-card">
              <Link href="/dashboard/properties/new">
                <Building2 /> Add property
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-lg">
              <Link href="/dashboard/finances/payments/new">
                <Plus /> Record payment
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

      {emptyPortfolio ? (
        <Panel variant="plain" title="Set up your portfolio" description="Two minutes to a live operating view.">
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="rounded-lg">
              <Link href="/dashboard/properties/new">
                <Building2 /> Add your first property
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-lg bg-card">
              <Link href="/dashboard/tenants/new">
                <Users /> Add a tenant
              </Link>
            </Button>
            <p className="self-center text-xs text-muted-foreground">
              Or import a CSV from the properties page.
            </p>
          </div>
        </Panel>
      ) : (
        <>
          {/* 1 — the pulse */}
          <div className="anim-row-in" style={{ animationDelay: "0ms" }}>
            <PulseStrip metrics={pulse} loading={loading || !data} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] anim-row-in" style={{ animationDelay: "80ms" }}>
            {/* 2 — the work queue and the ledger */}
            <div className="min-w-0 space-y-8">
              <Panel
                variant="plain"
                title="Waiting on you"
                description={
                  queue.length
                    ? "Ordered by what it costs to leave it"
                    : "Nothing outstanding"
                }
                action={
                  <Button asChild variant="ghost" size="sm" className="text-xs text-muted-foreground hover:text-primary">
                    <Link href="/dashboard/reports">
                      Full analytics <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                }
                bodyClassName="p-0"
              >
                {loading || !data ? (
                  <div className="space-y-px p-3">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div key={index} className="h-14 animate-pulse rounded-lg bg-muted/50" />
                    ))}
                  </div>
                ) : (
                  <WorkQueue
                    items={queue}
                    empty={
                      <div className="px-4 py-10 text-center">
                        <p className="text-[13.5px] font-medium text-foreground">Nothing is waiting</p>
                        <p className="mt-1 text-[12.5px] text-muted-foreground">
                          Every tenant is current, no lease is due and the queue is clear.
                        </p>
                      </div>
                    }
                  />
                )}
              </Panel>

            </div>

            {/* 3 — the context rail */}
            <div className="min-w-0 space-y-8">
              <Panel
                variant="plain"
                title="Portfolio"
                description={
                  data
                    ? `${data.portfolio.properties} propert${data.portfolio.properties === 1 ? "y" : "ies"}`
                    : "Loading"
                }
              >
                {loading || !data ? (
                  <div className="h-[168px] animate-pulse rounded-xl bg-muted/50" />
                ) : (
                  <PortfolioRail
                    occupancy={data.occupancy}
                    portfolio={data.portfolio}
                    completedWorkOrders={data.maintenance.completed}
                  />
                )}
              </Panel>

              <Panel
                variant="plain"
                title="Service"
                description="Open work orders by priority"
                action={
                  <Button asChild variant="ghost" size="sm" className="text-xs text-muted-foreground hover:text-primary">
                    <Link href="/dashboard/maintenance">
                      Open <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                }
              >
                {loading || !data ? (
                  <div className="h-[132px] animate-pulse rounded-xl bg-muted/50" />
                ) : data.maintenance.active === 0 ? (
                  <EmptyBlock
                    icon={Wrench}
                    title="The queue is clear"
                    description="Nothing open right now — new requests land here automatically."
                    className="py-6"
                  />
                ) : (
                  <div className="space-y-2.5">
                    {serviceRows.map((row) => (
                      <div key={row.label} className="flex items-center gap-3">
                        <span className="w-14 shrink-0 text-[12.5px] text-muted-foreground">{row.label}</span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className={cn("block h-full rounded-full", row.tone)}
                            style={{ width: `${row.value ? Math.max(6, (row.value / servicePeak) * 100) : 0}%` }}
                          />
                        </span>
                        <span className="w-5 shrink-0 text-right text-[12.5px] font-semibold tabular text-foreground">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <ActivityFeed />
            </div>
          </div>

          {/* 4 � cashflow, full width, below the fold */}
          <div className="anim-row-in" style={{ animationDelay: "160ms" }}>
          <Panel
            variant="plain"
            title="Cashflow"
            description={data ? `${data.periodLabel} � rent due against rent received` : "Current month"}
            action={
              <Button asChild variant="ghost" size="sm" className="text-xs text-muted-foreground hover:text-primary">
                <Link href="/dashboard/reports">
                  Full report <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            }
          >
            {loading || !data ? (
              <div className="h-[180px] animate-pulse rounded-xl bg-muted/50" />
            ) : (
              <CashflowLedger
                cashflow={data.cashflow}
                trend={data.trend}
                expensesByCategory={data.expensesByCategory}
                periodLabel={data.periodLabel}
              />
            )}
          </Panel>
          </div>
        </>
      )}
    </div>
  )
}
