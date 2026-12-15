import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { ArrowRight, ArrowUpRight, Check } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * A page section.
 *
 * `band` paints the whole section. The three brand surfaces are used one
 * at a time — a clay band, a sage band, a forest-ink band — so the page has
 * a colour rhythm instead of being one flat cream sheet. The content
 * inside a band is written with ink colours, because on a coloured
 * surface the ink is the text.
 */
export function Section({
  children,
  className,
  muted = false,
  bordered = false,
  band = "none",
}: {
  children: React.ReactNode
  className?: string
  muted?: boolean
  bordered?: boolean
  band?: "none" | "sage" | "clay" | "ink"
}) {
  return (
    <section
      data-band={band === "none" ? undefined : band}
      className={cn(
        "relative py-20 sm:py-24 lg:py-28",
        band === "none" && muted && "bg-muted/40",
        band === "none" && bordered && "border-y border-border/70",
        band === "sage" && "band-sage",
        band === "clay" && "band-clay",
        band === "ink" && "brand-sweep",
        className,
      )}
    >
      <div className="container-x">{children}</div>
    </section>
  )
}

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 m-caption font-semibold text-ink",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-[var(--m-clay)] ring-4 ring-[var(--m-clay-soft)]" />
      {children}
    </span>
  )
}

export function SectionHeader({
  eyebrow,
  title,
  intro,
  align = "left",
  action,
  tone = "default",
}: {
  eyebrow?: string
  title: React.ReactNode
  intro?: string
  align?: "left" | "center"
  action?: { label: string; href: string }
  /** `ink` is for a coloured band, where the ink is the text colour. */
  tone?: "default" | "ink"
}) {
  const onBand = tone === "ink"

  return (
    <div
      className={cn(
        "flex flex-col gap-5",
        align === "center" ? "items-center text-center" : "sm:flex-row sm:items-end sm:justify-between",
      )}
    >
      <div className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        {eyebrow ? (
          <p className={cn("eyebrow", onBand && "text-brand-ink/60")}>{eyebrow}</p>
        ) : null}
        <h2
          className={cn(
            "mt-4 m-h2",
            onBand ? "text-brand-ink" : "text-foreground",
          )}
        >
          {title}
        </h2>
        {intro ? (
          <p
            className={cn(
              "mt-4 max-w-xl m-body leading-7",
              onBand ? "text-brand-ink/70" : "text-muted-foreground",
            )}
          >
            {intro}
          </p>
        ) : null}
      </div>
      {action ? (
        <Link
          href={action.href}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 m-small font-semibold hover:underline",
            onBand ? "text-brand-ink" : "text-primary",
          )}
        >
          {action.label}
          <ArrowUpRight className="size-3.5" />
        </Link>
      ) : null}
    </div>
  )
}

export function FeatureCard({
  icon: Icon,
  title,
  body,
  href,
  className,
}: {
  icon: LucideIcon
  title: string
  body: string
  href?: string
  className?: string
}) {
  const inner = (
    <>
      <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
        <Icon className="size-[19px]" strokeWidth={1.9} />
      </span>
      <h3 className="mt-5 m-h3 font-semibold tracking-[-0.01em] text-foreground">{title}</h3>
      <p className="mt-2 m-small leading-6 text-muted-foreground">{body}</p>
      {href ? (
        <span className="mt-4 inline-flex items-center gap-1 m-caption font-semibold text-primary">
          Learn more <ArrowUpRight className="size-3.5" />
        </span>
      ) : null}
    </>
  )

  const classes = cn(
    "group block rounded-[18px] border border-border/60 bg-white p-6 transition-colors duration-200",
    href && "hover:border-primary/40",
    className,
  )

  if (href) {
    return (
      <Link href={href} className={classes}>
        {inner}
      </Link>
    )
  }
  return <div className={classes}>{inner}</div>
}

export function MetricStrip({
  items,
}: {
  items: Array<{ value: string; label: string }>
}) {
  return (
    <div className="grid grid-cols-2 divide-border/70 border-y border-border/70 sm:grid-cols-4 sm:divide-x">
      {items.map((item) => (
        <div key={item.label} className="px-1 py-6 sm:px-6">
          <p className="m-h4 font-semibold tracking-[-0.03em] text-foreground tabular sm:m-h4">
            {item.value}
          </p>
          <p className="mt-1 m-caption leading-5 text-muted-foreground">{item.label}</p>
        </div>
      ))}
    </div>
  )
}

export function CheckList({
  items,
  className,
  tone = "default",
}: {
  items: string[]
  className?: string
  /** `ink` is for a coloured band, where the ink is the text colour. */
  tone?: "default" | "ink"
}) {
  const onBand = tone === "ink"

  return (
    <ul className={cn("space-y-2.5", className)}>
      {items.map((item) => (
        <li
          key={item}
          className={cn(
            "flex items-start gap-2.5 m-small leading-6",
            onBand ? "text-brand-ink/80" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
              onBand ? "bg-brand-ink/12 text-brand-ink" : "bg-secondary text-primary",
            )}
          >
            <Check className="size-2.5" strokeWidth={3} />
          </span>
          {item}
        </li>
      ))}
    </ul>
  )
}

export function CtaBand({
  title,
  body,
  primary,
  secondary,
  note,
}: {
  title: string
  body: string
  primary: { label: string; href: string }
  secondary?: { label: string; href: string }
  note?: string
}) {
  return (
    <Section>
      <div className="relative overflow-hidden rounded-[24px] bg-[var(--m-ink-deep)] px-6 py-12 text-white sm:px-12 lg:py-16">
        <div className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-[var(--m-clay)]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 size-72 rounded-full bg-[var(--m-green)]/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <h2 className="m-h4 leading-[1.08] tracking-[-0.04em] text-white sm:m-h2">
            {title}
          </h2>
          <p className="mt-4 max-w-xl m-body leading-7 text-white/65">{body}</p>
          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <Link
              href={primary.href}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--m-clay)] px-5 m-small font-bold text-[var(--m-ink)] transition-transform duration-300 ease-expo hover:-translate-y-0.5"
            >
              {primary.label}
              <ArrowRight className="size-4" />
            </Link>
            {secondary ? (
              <Link
                href={secondary.href}
                className="inline-flex h-11 items-center justify-center rounded-full border border-white/25 px-5 m-small font-bold text-white transition-colors hover:bg-white/10"
              >
                {secondary.label}
              </Link>
            ) : null}
          </div>
          {note ? <p className="mt-4 m-micro text-white/50">{note}</p> : null}
        </div>
      </div>
    </Section>
  )
}

export function FaqList({ items }: { items: Array<{ q: string; a: string }> }) {
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <details key={item.q} className="group rounded-[14px] border border-border/60 bg-white px-5 py-4 sm:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 m-body font-medium text-foreground [&::-webkit-details-marker]:hidden">
            {item.q}
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-colors group-open:border-primary/30 group-open:bg-secondary group-open:text-primary">
              <span className="m-small leading-none group-open:hidden">+</span>
              <span className="hidden m-small leading-none group-open:block">−</span>
            </span>
          </summary>
          <p className="mt-3 max-w-2xl m-small leading-7 text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
  )
}
