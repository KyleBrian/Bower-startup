import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * A quiet context row for dashboard pages.
 *
 * Page titles belong in the surrounding navigation and browser title. Keep
 * this component focused on concise supporting context and page actions so
 * dashboard screens do not repeat their title or add introductory headings.
 */
export function PageHeader({
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title?: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {description ? (
          <p className="max-w-2xl text-[13px] font-medium leading-5 tracking-[-0.01em] text-muted-foreground sm:text-[13.5px]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  )
}
