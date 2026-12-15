import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"
import { cn } from "@/lib/utils"

export interface StatCardProps {
  label: string
  value: string | number
  icon?: LucideIcon
  href?: string
  hint?: string
  trend?: {
    value: string
    direction?: "up" | "down" | "flat"
    /** Colour follows the metric, not the direction. */
    tone?: "positive" | "negative" | "neutral"
  }
  className?: string
}

/**
 * One metric, as a CELL in a strip.
 *
 * This used to be a card: a rounded panel with its own border, its
 * own shadow and a coloured icon tile in the corner. Four of them in
 * a row meant four boxes and four icon colours, and a page that
 * opened with them looked like a dashboard template rather than a
 * workspace. The colour was the loudest part of it: four tiles in
 * four different hues, next to each other, matching nothing.
 *
 * Now it is a cell: no border of its own, no shadow, one hairline
 * between it and its neighbours, and the icon is a small monochrome
 * glyph beside the label. The row reads across, the numbers can be
 * compared without hunting, and there is exactly one accent on the
 * page because the page has exactly one accent.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  href,
  hint,
  trend,
  className,
}: StatCardProps) {
  const tone =
    trend?.tone ?? (trend?.direction === "down" ? "negative" : trend ? "positive" : "neutral")
  const TrendIcon = trend?.direction === "down" ? ArrowDownRight : trend?.direction === "flat" ? Minus : ArrowUpRight

  const body = (
    <>
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        {Icon ? <Icon className="size-3.5 shrink-0 opacity-70" strokeWidth={2} /> : null}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1.5 text-[21px] font-semibold leading-none tracking-[-0.03em] text-foreground tabular">
        {value}
      </p>
      <p className="mt-2 flex min-h-4 flex-wrap items-center gap-1.5 text-[11px] leading-4">
        {trend ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium",
              tone === "positive" && "bg-success/10 text-success",
              tone === "negative" && "bg-destructive/10 text-destructive",
              tone === "neutral" && "bg-muted text-muted-foreground",
            )}
          >
            <TrendIcon className="size-3" strokeWidth={2.4} />
            {trend.value}
          </span>
        ) : null}
        {hint ? <span className="truncate text-muted-foreground">{hint}</span> : null}
      </p>
    </>
  )

  const classes = cn(
    "group block bg-background px-4 py-3.5 transition-colors duration-200",
    href &&
      "hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    className,
  )

  if (href) {
    return (
      <Link href={href} className={classes}>
        {body}
      </Link>
    )
  }
  return <div className={classes}>{body}</div>
}
