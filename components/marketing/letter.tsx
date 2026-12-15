import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { ArrowRight, ArrowUpRight, Check, Plus } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * The public site's building blocks.
 *
 * Presentation follows the Proxera reference: a dark opening, then a light
 * airy page with generous section padding, light-weight headings with one
 * bold word, white rounded cards and 8px buttons. Colours are Bower's own
 * — black-green, forest and clay. No Proxera copy, marks or assets
 * are used.
 */

/* ------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* ------------------------------------------------------------------------- */

export function MintButton({
  href,
  children,
  className,
  size = "md",
}: {
  href: string
  children: React.ReactNode
  className?: string
  size?: "sm" | "md" | "lg"
}) {
  return (
    <Link
      href={href}
      className={cn(
        "m-cta",
        size === "sm" && "h-9 px-4 m-small",
        size === "md" && "h-11 px-5 m-small",
        size === "lg" && "h-[52px] px-7 m-body",
        className,
      )}
    >
      {children}
    </Link>
  )
}

export function GhostButton({
  href,
  children,
  className,
  size = "md",
}: {
  href: string
  children: React.ReactNode
  className?: string
  size?: "sm" | "md" | "lg"
}) {
  return (
    <Link
      href={href}
      className={cn(
        "m-cta-ghost",
        size === "sm" && "h-9 px-4 m-small",
        size === "md" && "h-11 px-5 m-small",
        size === "lg" && "h-[52px] px-7 m-body",
        className,
      )}
    >
      {children}
    </Link>
  )
}

export function LightButton({
  href,
  children,
  className,
  size = "md",
}: {
  href: string
  children: React.ReactNode
  className?: string
  size?: "sm" | "md" | "lg"
}) {
  return (
    <Link
      href={href}
      className={cn(
        "m-cta-light",
        size === "sm" && "h-9 px-4 m-small",
        size === "md" && "h-11 px-5 m-small",
        size === "lg" && "h-[52px] px-7 m-body",
        className,
      )}
    >
      {children}
    </Link>
  )
}

export function GlassButton({
  href,
  children,
  className,
  size = "md",
}: {
  href: string
  children: React.ReactNode
  className?: string
  size?: "sm" | "md" | "lg"
}) {
  return (
    <Link
      href={href}
      className={cn(
        "m-cta-glass",
        size === "sm" && "h-9 px-4 m-small",
        size === "md" && "h-11 px-5 m-small",
        size === "lg" && "h-[52px] px-7 m-body",
        className,
      )}
    >
      {children}
    </Link>
  )
}

/* ------------------------------------------------------------------------- */
/* Section heading                                                            */
/* ------------------------------------------------------------------------- */

export function SectionIntro({
  eyebrow,
  title,
  intro,
  align = "center",
}: {
  eyebrow?: string
  title: React.ReactNode
  intro?: string
  align?: "left" | "center"
}) {
  return (
    <div className={cn(align === "center" ? "mx-auto max-w-[820px] text-center" : "max-w-[680px]")}>
      {eyebrow ? <p className="m-eyebrow">{eyebrow}</p> : null}
      <h2 className={cn("m-h2 text-ink", eyebrow ? "mt-4" : "")}>{title}</h2>
      {intro ? (
        <p
          className={cn(
            "m-lead mt-5 max-w-[56ch] text-muted-foreground",
            align === "center" && "mx-auto",
          )}
        >
          {intro}
        </p>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------------- */
/* The trust strip                                                            */
/* ------------------------------------------------------------------------- */

/**
 * The Proxera logo strip, in Bower form: one quiet line naming the markets
 * the product is built for, with the eight cities ruled underneath.
 */
export function TrustPanel({
  lead,
  accent,
  tail,
  marks,
}: {
  lead: string
  accent: string
  tail: string
  marks: Array<{ name: string; code: string }>
}) {
  return (
    <section className="relative">
      <div className="container-x py-14 lg:py-16">
        <p className="text-center m-body text-muted-foreground">
          {lead} <strong className="font-semibold text-ink">{accent}</strong> {tail}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 sm:gap-x-12">
          {marks.map((mark) => (
            <span key={mark.name} className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[var(--m-clay-strong)]" aria-hidden="true" />
              <span className="m-body font-medium tracking-[-0.01em] text-ink/75">{mark.name}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------- */
/* The three-column value row                                                 */
/* ------------------------------------------------------------------------- */

export function ValueColumns({
  title,
  intro,
  items,
}: {
  title: React.ReactNode
  intro: string
  items: Array<{ label: string; body: string }>
}) {
  return (
    <section className="relative">
      <div className="container-x py-20 lg:py-28">
        <div className="max-w-[720px]">
          <h2 className="m-h2 text-ink">{title}</h2>
          <p className="m-lead mt-5 max-w-[54ch] text-muted-foreground">{intro}</p>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-8 border-t border-border pt-8 sm:grid-cols-3">
          {items.map((item) => (
            <div key={item.label}>
              <p className="m-eyebrow">{item.label}</p>
              <p className="mt-3 m-body leading-7 text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------- */
/* Numbered feature card                                                      */
/* ------------------------------------------------------------------------- */

/**
 * One numbered feature: a white card with the argument on one side and the
 * product on the other, alternating down the page.
 */
export function FeatureRow({
  index,
  eyebrow,
  title,
  body,
  points,
  link,
  visual,
  flip = false,
}: {
  index: string
  eyebrow: string
  title: string
  body: string
  points: string[]
  link: { label: string; href: string }
  visual: React.ReactNode
  flip?: boolean
}) {
  return (
    <div className="grid grid-cols-1 items-center gap-x-12 gap-y-8 rounded-[22px] border border-border/60 bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-20px_rgba(12,20,17,0.22)] sm:p-10 lg:grid-cols-2 lg:p-12">
      <div className={cn(flip && "lg:order-2")}>
        <p className="m-eyebrow">
          {index} · {eyebrow}
        </p>
        <h3 className="mt-4 text-[clamp(1.6rem,2.5vw,2.25rem)] leading-[1.14] tracking-[-0.03em] text-ink">
          {title}
        </h3>
        <p className="m-body mt-4 max-w-[46ch] leading-7 text-muted-foreground">{body}</p>
        <ul className="mt-6 space-y-2.5">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 m-small leading-6 text-ink/80">
              <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-[var(--m-clay)] text-ink">
                <Check className="size-2.5" strokeWidth={3} />
              </span>
              {point}
            </li>
          ))}
        </ul>
        <Link
          href={link.href}
          className="mt-6 inline-flex items-center gap-1.5 m-small font-semibold text-[var(--m-green)] hover:underline"
        >
          {link.label} <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
      <div className={cn(flip && "lg:order-1")}>
        <div className="rounded-2xl bg-[radial-gradient(120%_90%_at_50%_0%,#fbfaf8_0%,#f1eee8_100%)] p-4 sm:p-5">
          {visual}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------- */
/* The big statement                                                          */
/* ------------------------------------------------------------------------- */

export function BigStatement({
  statement,
  notes,
}: {
  statement: React.ReactNode
  notes: Array<{ label: string; note: string }>
}) {
  return (
    <section className="relative">
      <div className="container-x py-20 lg:py-28">
        <p className="m-statement mx-auto max-w-[900px] text-center text-ink text-balance">
          {statement}
        </p>

        <div className="mt-14 grid grid-cols-1 gap-x-8 gap-y-8 rounded-[22px] border border-border/60 bg-white p-8 sm:grid-cols-2 lg:grid-cols-4 lg:p-10">
          {notes.map((item) => (
            <div key={item.label}>
              <p className="m-body font-semibold text-ink">{item.label}</p>
              <p className="mt-2 max-w-[34ch] m-small leading-6 text-muted-foreground">{item.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------- */
/* The steps                                                                  */
/* ------------------------------------------------------------------------- */

export function StepList({
  eyebrow,
  title,
  intro,
  items,
  cta,
}: {
  eyebrow: string
  title: React.ReactNode
  intro: string
  items: Array<{ title: string; body: string }>
  cta: { label: string; href: string }
}) {
  return (
    <section className="relative">
      <div className="container-x py-20 lg:py-28">
        <SectionIntro eyebrow={eyebrow} title={title} intro={intro} />
        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {items.map((item, index) => (
            <div key={item.title} className="rounded-[18px] border border-border/60 bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-20px_rgba(12,20,17,0.22)] sm:p-7">
              <div className="grid h-32 place-items-center rounded-xl bg-[radial-gradient(120%_90%_at_50%_0%,#fbfaf8_0%,#f2efe9_100%)]">
                <span className="text-[54px] font-light leading-none tracking-[-0.04em] text-ink/85">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 className="mt-6 text-[1.2rem] leading-[1.3] text-ink">{item.title}</h3>
              <p className="mt-2 m-small leading-6 text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex justify-center">
          <MintButton href={cta.href}>
            {cta.label} <ArrowRight className="size-4" />
          </MintButton>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------- */
/* The centred FAQ                                                            */
/* ------------------------------------------------------------------------- */

export function FaqSplit({
  eyebrow,
  title,
  intro,
  items,
}: {
  eyebrow: string
  title: string
  intro: string
  items: Array<{ q: string; a: string }>
}) {
  return (
    <section className="relative">
      <div className="container-x py-20 lg:py-28">
        <SectionIntro eyebrow={eyebrow} title={title} intro={intro} />
        <div className="mx-auto mt-12 max-w-[820px] space-y-2.5">
          {items.map((item) => (
            <details key={item.q} className="group rounded-[14px] border border-border/60 bg-white px-5 py-1 sm:px-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 [&::-webkit-details-marker]:hidden">
                <span className="m-body font-medium leading-6 text-ink">{item.q}</span>
                <Plus className="size-4 shrink-0 text-ink/50 transition-transform duration-300 group-open:rotate-45" />
              </summary>
              <p className="max-w-[62ch] pb-5 m-small leading-7 text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------- */
/* The privacy sheet                                                          */
/* ------------------------------------------------------------------------- */

export function PrivacySheet({
  eyebrow,
  statement,
  strong,
  tail,
  items,
  cta,
}: {
  eyebrow: string
  statement: string
  strong: string
  tail: string
  items: Array<{ icon?: LucideIcon; title: string; body: string }>
  cta: { label: string; href: string }
}) {
  return (
    <section className="relative">
      <div className="container-x py-6 lg:py-10">
        <div className="rounded-[28px] bg-[var(--m-clay)] px-6 py-16 text-center sm:px-12 lg:py-20">
          <p className="m-eyebrow !text-ink/60">{eyebrow}</p>
          <p className="mx-auto mt-5 max-w-[820px] text-[clamp(1.4rem,2.3vw,1.9rem)] leading-[1.25] tracking-[-0.025em] text-balance text-ink">
            {statement} <strong className="font-bold">{strong}</strong> {tail}
          </p>

          <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-8 border-t border-ink/15 pt-8 text-left sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <div key={item.title}>
                {item.icon ? (
                  <item.icon className="size-6 text-ink" strokeWidth={1.5} />
                ) : null}
                <p className="mt-4 m-body font-semibold tracking-[-0.01em] text-ink">{item.title}</p>
                <p className="mt-2 m-caption leading-6 text-ink/70">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <Link
              href={cta.href}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-ink px-6 m-small font-semibold text-bone transition-transform duration-300 ease-expo hover:-translate-y-0.5"
            >
              {cta.label} <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------- */
/* The closing band                                                           */
/* ------------------------------------------------------------------------- */

export function ClosingLight({
  eyebrow,
  title,
  body,
  cta,
  secondary,
  visual,
}: {
  eyebrow: string
  title: string
  body: string
  cta: { label: string; href: string }
  secondary?: { label: string; href: string }
  visual: React.ReactNode
}) {
  return (
    <section className="relative">
      <div className="m-band-light border-y border-border/70">
        <div className="container-x grid grid-cols-1 items-center gap-x-14 gap-y-12 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <p className="m-eyebrow">{eyebrow}</p>
            <h2 className="m-h2 mt-4 max-w-[16ch] text-ink">{title}</h2>
            <p className="m-lead mt-5 max-w-[44ch] text-muted-foreground">{body}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <MintButton href={cta.href} size="lg">
                {cta.label} <ArrowRight className="size-4" />
              </MintButton>
              {secondary ? (
                <GhostButton href={secondary.href} size="lg">
                  {secondary.label}
                </GhostButton>
              ) : null}
            </div>
          </div>
          <div>
            <div className="rounded-[22px] border border-border/70 bg-background p-3">
              {visual}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
