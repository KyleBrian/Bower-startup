import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Section wrapper shared across workspace pages.
 *
 * Both variants are flat. `surface` is the default: a block that starts
 * with a hairline top rule and sits directly on the canvas — no box and
 * no shadow. `plain` is fully open: no rule and no padding, for layouts
 * that supply their own spacing and dividers.
 */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
  footer,
  divided = true,
  bodyClassName,
  variant = "surface",
}: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  children?: ReactNode
  className?: string
  contentClassName?: string
  bodyClassName?: string
  footer?: ReactNode
  divided?: boolean
  variant?: "surface" | "plain"
}) {
  const hasHeader = Boolean(title || description || action)
  const plain = variant === "plain"

  return (
    <section
      className={cn(
        "flex min-w-0 flex-col",
        plain
          ? "overflow-visible rounded-none border-0 bg-transparent shadow-none"
          : "border-t-2 border-foreground/15",
        className,
      )}
    >
      {hasHeader ? (
        <div
          className={cn(
            plain
              ? "flex flex-wrap items-start justify-between gap-3 px-0 py-3"
              : "flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-3",
            divided && "border-b border-border/70",
          )}
        >
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[15px] font-semibold leading-6 tracking-[-0.01em] text-foreground">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? <div className="flex shrink-0 items-center gap-1.5">{action}</div> : null}
        </div>
      ) : null}
      <div
        className={cn(
          plain ? "min-w-0 flex-1 px-0 py-3" : "min-w-0 flex-1 px-5 py-4",
          bodyClassName,
          contentClassName,
        )}
      >
        {children}
      </div>
      {footer ? (
        <div className={cn("border-t border-border/70 px-5 py-3", plain && "px-0")}>{footer}</div>
      ) : null}
    </section>
  )
}
