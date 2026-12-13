import type { ReactNode } from "react"

/**
 * Dashboard page actions only.
 *
 * The active navigation already identifies the current destination, so
 * repeating page names, eyebrow labels and introductory copy adds noise.
 * Keep contextual actions available without rendering a second page intro.
 */
export function PageHeader({
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  if (!actions) return null

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {actions}
    </div>
  )
}
