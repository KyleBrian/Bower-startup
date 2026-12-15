import Link from "next/link"
import { ArrowUpRight } from "lucide-react"

/**
 * Proof, not promises.
 *
 * No invented testimonials and no review scores nobody can check. Four
 * things a visitor can open for themselves, set as a white card grid in
 * the same style as the rest of the public site.
 */

const proof = [
  {
    title: "The security model",
    body: "Every table is scoped to one company by row-level security. Documents open through links that expire.",
    href: "/security",
    label: "Read the security page",
  },
  {
    title: "The price, in full",
    body: "One flat monthly price in KES. No commission on rent, no setup fee, no per-feature paywall.",
    href: "/pricing",
    label: "See the price",
  },
  {
    title: "The status, in public",
    body: "Planned maintenance and incidents are posted on a status page you can read without an account.",
    href: "/status",
    label: "Open the status page",
  },
  {
    title: "The terms, written out",
    body: "Privacy, cookies, the data processing agreement and acceptable use, in plain language.",
    href: "/legal/privacy",
    label: "Read the legal pages",
  },
]

export function ProofPanel() {
  return (
    <section className="relative">
      <div className="container-x py-20 lg:py-28">
        <div className="mx-auto max-w-[820px] text-center">
          <p className="m-eyebrow">What you can check</p>
          <h2 className="m-h2 mt-4 text-ink">
            Proof, <strong>not promises.</strong>
          </h2>
          <p className="m-lead mx-auto mt-5 max-w-[52ch] text-muted-foreground">
            Every claim on this page points at something you can open: the
            security model, the price, the status page and the legal terms.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {proof.map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="group flex flex-col rounded-[18px] border border-border/60 bg-white p-7 transition-colors hover:border-[var(--m-green)]/40 sm:p-8"
            >
              <h3 className="text-[1.2rem] leading-[1.3] text-ink">{item.title}</h3>
              <p className="m-small mt-2 max-w-[46ch] leading-6 text-muted-foreground">{item.body}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 m-small font-semibold text-[var(--m-green)]">
                {item.label}
                <ArrowUpRight className="size-3.5 transition-transform duration-300 ease-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
