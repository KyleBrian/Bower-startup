"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Skeleton } from "@/components/ui/skeleton"
import { Panel } from "@/components/dashboard/panel"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import { StatusPill } from "@/components/dashboard/status-pill"
import { Activity, CircleDollarSign, StickyNote, Wrench } from "lucide-react"
import { cn, formatCurrency, formatDate } from "@/lib/utils"

type ActivityItem = {
  type: "payment" | "expense" | "maintenance" | "note"
  id: string
  timestamp: string
  title: string
  subtitle: string
  href: string
  badge?: string
  badgeTone?: "default" | "success" | "warning" | "destructive" | "muted"
  amount?: number
}

export type LeaseAlert = {
  tenant_id: string
  tenant_name: string
  tenant_email?: string | null
  tenant_phone?: string | null
  property_id: string | null
  property_name: string
  lease_end_date: string
  days_until_expiry: number
  severity: "expired" | "critical" | "warning" | "upcoming"
}

const typeIcons = {
  payment: CircleDollarSign,
  expense: CircleDollarSign,
  maintenance: Wrench,
  note: StickyNote,
}

const toneTile: Record<string, string> = {
  default: "bg-secondary text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
}

export function ActivityFeed() {
  const [items, setItems] = useState<ActivityItem[] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetch("/api/dashboard/activity")
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed")
        return r.json()
      })
      .then((d) => {
        if (!cancelled) setItems(d)
      })
      .catch(() => {
        if (!cancelled) setItems([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Panel
      title="Recent activity"
      description="Payments, expenses, work orders and notes"
      variant="plain"
      bodyClassName="p-3"
    >
      {loading ? (
        <div className="space-y-2 p-1">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : !items || items.length === 0 ? (
        <EmptyBlock
          icon={Activity}
          title="No activity yet"
          description="Your workspace events will appear here as you record them."
          className="py-8"
        />
      ) : (
        <div className="space-y-0.5">
          {items.slice(0, 5).map((item) => {
            const Icon = typeIcons[item.type] || Activity
            return (
              <Link
                key={item.id}
                href={item.href}
                className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg",
                    toneTile[item.badgeTone || "default"],
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-foreground">{item.title}</span>
                    {item.amount !== undefined ? (
                      <span
                        className={cn(
                          "text-[11px] font-semibold tabular",
                          item.amount < 0 ? "text-destructive" : "text-success",
                        )}
                      >
                        {formatCurrency(Math.abs(item.amount))}
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">{item.subtitle}</span>
                </span>
                <span className="shrink-0 text-[10.5px] text-muted-foreground">{formatDate(item.timestamp)}</span>
              </Link>
            )
          })}
        </div>
      )}
    </Panel>
  )
}
