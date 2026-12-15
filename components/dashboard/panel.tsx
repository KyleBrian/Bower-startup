import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Section wrapper shared across workspace pages.
 *
 * Surface panels remain the default for existing screens. Dashboard sections
 * can opt into a plain variant that uses spacing and hairline dividers instead
 * of enclosing every piece of content in another card.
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
  return (
    <section
      className={cn(
        variant === "plain"
          ? "flex min-w-0 flex-col overflow-visible rounded-none border-0 bg-transparent shadow-none"
          : "flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card",
        className,
      )}
    >
      {hasHeader ? (
        <div
          className={cn(
            variant === "plain"
              ? "flex flex-wrap items-start justify-between gap-3 px-0 py-3"
              : "flex flex-wrap items-start justify-between gap-3 px-5 py-4",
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
      <div className={cn(variant === "plain" ? "min-w-0 flex-1 px-0 py-3" : "min-w-0 flex-1 px-5 py-4", bodyClassName, contentClassName)}>
        {children}
      </div>
      {footer ? (
        <div className={cn("border-t border-border/70 px-5 py-3", variant === "plain" ? "bg-transparent px-0" : "bg-muted/25")}>{footer}</div>
      ) : null}
    </section>
  )
}
