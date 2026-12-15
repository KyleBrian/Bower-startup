import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * The page's own heading.
 *
 * Every dashboard page passes an eyebrow and a title, and this row used to
 * drop both on the floor: only the description rendered. The page then had
 * no `h1`, and the browser had no heading to name the screen for a screen
 * reader. The title is set once here, at the top of the page, and the ruled
 * line under it tells the reader that the content below belongs to it.
 *
 * Pages that only pass a description still get a quiet context row.
 */
export function PageHeader({
  eyebrow,
  title,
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
  const hasHeading = Boolean(eyebrow || title)

  return (
    <header
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        hasHeading && "border-b border-border/60 pb-4",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        {title ? (
          <h1 className="mt-1.5 text-[24px] font-semibold leading-[1.05] tracking-[-0.035em] text-foreground sm:text-[28px]">
            {title}
          </h1>
        ) : null}
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[13px] font-medium leading-5 tracking-[-0.01em] text-muted-foreground sm:text-[13.5px]">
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
