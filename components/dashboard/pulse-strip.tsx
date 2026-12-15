import Link from "next/link"
import { cn } from "@/lib/utils"

export interface PulseMetric {
  label: string
  value: string | number
  hint?: string
  delta?: { value: string; tone: "good" | "bad" | "flat" }
  href?: string
}

/**
 * The pulse — one surface, five numbers.
 *
 * The dashboard used to open with four floating stat cards, then a second row
 * of four attention tiles, then a third row of four portfolio tiles. Twelve
 * boxes before any content, and no answer to the only question that matters:
 * what needs me today.
 *
 * This is a single ruled strip instead. Every metric sits in the same band,
 * separated by hairlines, so the eye reads across rather than down and the
 * numbers can be compared without hunting.
 */
export function PulseStrip({
  metrics,
  loading = false,
}: {
  metrics: PulseMetric[]
  loading?: boolean
}) {
  // The strip is a grid, so the number of columns has to match the
  // number of metrics. Five metrics in a six-column grid leaves an
  // empty cell at the end — a hole in the panel, which is exactly
  // the kind of thing this component exists to avoid.
  const columns = Math.min(Math.max(metrics.length, 2), 6)

  if (loading) {
    return (
      <div
        className={cn(
          "grid grid-cols-2 divide-x divide-y divide-border/60 border-y border-border/60 sm:grid-cols-3",
          columns === 4 && "lg:grid-cols-4",
          columns === 5 && "lg:grid-cols-5",
          columns === 6 && "lg:grid-cols-6",
        )}
      >
        {Array.from({ length: columns }).map((_, index) => (
          <div key={index} className="h-[78px] animate-pulse bg-muted/40" />
        ))}
      </div>
    )
  }

  return (
    <section
      className={cn(
        "grid grid-cols-2 divide-x divide-y divide-border/60 border-y border-border/60 sm:grid-cols-3",
        columns === 4 && "lg:grid-cols-4",
        columns === 5 && "lg:grid-cols-5",
        columns === 6 && "lg:grid-cols-6",
      )}
    >
      {metrics.map((metric) => {
        const body = (
          <>
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {metric.label}
            </p>
            <p className="mt-1.5 text-[21px] font-semibold leading-none tracking-[-0.03em] tabular text-foreground">
              {metric.value}
            </p>
            <p className="mt-2 flex items-baseline gap-1.5 text-[11px] leading-4">
              {metric.delta ? (
                <span
                  className={cn(
                    "shrink-0 font-semibold",
                    metric.delta.tone === "good" && "text-success",
                    metric.delta.tone === "bad" && "text-destructive",
                    metric.delta.tone === "flat" && "text-muted-foreground",
                  )}
                >
                  {metric.delta.value}
                </span>
              ) : null}
              {metric.hint ? <span className="truncate text-muted-foreground">{metric.hint}</span> : null}
            </p>
          </>
        )

        const base =
          "block px-4 py-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"

        return metric.href ? (
          <Link key={metric.label} href={metric.href} className={cn(base, "hover:bg-secondary/40")}>
            {body}
          </Link>
        ) : (
          <div key={metric.label} className={base}>
            {body}
          </div>
        )
      })}
    </section>
  )
}
