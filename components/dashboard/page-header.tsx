import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Shared dashboard context row.
 * The active navigation owns the page name; this row keeps useful
 * one-line context and page actions without repeating the heading.
 */
export function PageHeader({
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn("flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", className)}>
      {description ? (
        <p className="max-w-2xl text-[13px] font-medium leading-5 tracking-[-0.01em] text-muted-foreground sm:text-[13.5px]">
          {description}
        </p>
      ) : <span />}
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
