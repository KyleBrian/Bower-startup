import Link from "next/link"
import { FileText, Repeat2, Users, Wrench } from "lucide-react"

export interface Occupancy {
  rate: number
  occupied: number
  vacant: number
  maintenance: number
  total: number
}

export interface PortfolioCounts {
  properties: number
  activeTenants: number
  documents: number
  recurringExpenses: number
}

const RADIUS = 28
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * Portfolio health — the context rail.
 *
 * One ring for occupancy, because occupancy is the one ratio a landlord
 * checks first, and the four record counts underneath it as a ruled grid
 * rather than four more cards. Everything here is a link: the rail exists
 * so the next click is one gesture away.
 */
export function PortfolioRail({
  occupancy,
  portfolio,
  completedWorkOrders = 0,
}: {
  occupancy: Occupancy
  portfolio: PortfolioCounts
  completedWorkOrders?: number
}) {
  const rate = Math.min(100, Math.max(0, occupancy.rate))
  const dash = (rate / 100) * CIRCUMFERENCE

  const status = [
    { label: "Occupied", value: occupancy.occupied, colour: "bg-primary" },
    { label: "Vacant", value: occupancy.vacant, colour: "bg-chart-2" },
    { label: "In service", value: occupancy.maintenance, colour: "bg-chart-3" },
  ]

  // The pulse strip already carries the headline counts, so this grid holds
  // the record counts that are not on it.
  const records = [
    { label: "Tenants", value: portfolio.activeTenants, icon: Users, href: "/dashboard/tenants" },
    { label: "Documents", value: portfolio.documents, icon: FileText, href: "/dashboard/documents" },
    { label: "Recurring", value: portfolio.recurringExpenses, icon: Repeat2, href: "/dashboard/finances" },
    { label: "Closed", value: completedWorkOrders, icon: Wrench, href: "/dashboard/maintenance" },
  ]

  return (
    <div>
      <div className="flex items-center gap-5">
        <div className="relative size-[94px] shrink-0">
          <svg viewBox="0 0 72 72" className="size-full -rotate-90">
            <circle
              cx="36"
              cy="36"
              r={RADIUS}
              fill="none"
              stroke="var(--border)"
              strokeWidth="7"
            />
            <circle
              cx="36"
              cy="36"
              r={RADIUS}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
            />
          </svg>
          <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[19px] font-semibold leading-none tracking-[-0.03em] tabular text-foreground">
              {rate}%
            </span>
            <span className="mt-1 text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
              occupied
            </span>
          </span>
        </div>

        <ul className="min-w-0 flex-1 space-y-2">
          {status.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-[12.5px]">
              <span className={`size-2 shrink-0 rounded-full ${item.colour}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.label}</span>
              <span className="font-semibold tabular text-foreground">{item.value}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-5">
        {records.map((record) => (
          <Link
            key={record.label}
            href={record.href}
            className="group flex min-w-0 items-center gap-2.5 border-t border-border/70 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <record.icon
              className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
              strokeWidth={1.9}
            />
            <span className="min-w-0">
              <span className="block truncate text-[11px] text-muted-foreground">{record.label}</span>
              <span className="block text-[15px] font-semibold leading-tight tabular text-foreground">
                {record.value}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
