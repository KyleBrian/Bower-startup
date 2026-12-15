import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CircleDollarSign,
  EyeOff,
  FileText,
  GitMerge,
  KeyRound,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from "lucide-react"
import { PLANS, TRIAL_DAYS, formatPrice } from "@/lib/pricing"
import {
  BigStatement,
  ClosingLight,
  FaqSplit,
  FeatureAccordion,
  GhostButton,
  MintButton,
  NavyHeading,
  NavyMatrix,
  PrivacySheet,
} from "@/components/marketing/letter"
import {
  DashboardPreview,
  MaintenancePreview,
  ReconciliationPreview,
} from "@/components/marketing/product-preview"
import { CompanyPreview } from "@/components/marketing/company-preview"

/**
 * The public site.
 *
 * The page explains what Bower does through real product workflows,
 * clear product visuals and verifiable capabilities — not manufactured
 * adoption signals, placeholder testimonials or decorative statistics.
 *
 * The visual system is the navy/panel/mint one; the structure follows the
 * same argument all the way down.
 */

const capabilities = [
  {
    icon: Wallet,
    title: "Rent collection",
    body: "Paybill and STK prompts. Every payment matched to its tenancy before it reaches the ledger.",
    href: "/features/rent-collection",
  },
  {
    icon: GitMerge,
    title: "Reconciliation",
    body: "One queue for the payments that need a human, with the receipt, the amount and the payer.",
    href: "/features/paybill-integration",
  },
  {
    icon: Wrench,
    title: "Maintenance",
    body: "Request, priority, contractor and completion date on the same record.",
    href: "/features/maintenance",
  },
  {
    icon: CalendarClock,
    title: "Leases & expiry",
    body: "Every lease ending in the next 60 days, surfaced before it becomes a vacancy.",
    href: "/features/tenant-records",
  },
  {
    icon: FileText,
    title: "Documents",
    body: "Leases, IDs and certificates with expiry alerts and short-lived signed links.",
    href: "/features/documents",
  },
  {
    icon: BarChart3,
    title: "Reports",
    body: "Arrears, occupancy and net position, ready for the owner without a spreadsheet.",
    href: "/features/reports",
  },
]

const faqs = [
  {
    q: "I have been sold the “all-in-one platform” story before. What is different here?",
    a: "Bower is built around one thing: the month closes. Every workflow exists because it moves rent, a tenancy or a service record forward. If a feature does not help you close the month, it is not in the product.",
  },
  {
    q: "Do you take a percentage of rent?",
    a: "No. Bower is a flat monthly subscription. Standard Safaricom charges for M-Pesa transactions still apply on the paybill side, but we never take a cut of the rent itself.",
  },
  {
    q: "Can tenants pay without installing anything?",
    a: "Yes. Tenants pay your paybill the way they already do, or receive an M-Pesa prompt on their phone. There is nothing for them to install and nothing for them to learn.",
  },
  {
    q: "What happens to a payment I cannot match automatically?",
    a: "It sits in one review queue with the receipt, the amount and the payer. Match it once and the ledger, the tenant record and the report all agree.",
  },
  {
    q: "Can I bring my existing portfolio in?",
    a: "Yes. Properties, tenants and payments import from CSV. For larger portfolios we help with the import rather than sending you a template.",
  },
  {
    q: "What happens after the trial?",
    a: `You get ${TRIAL_DAYS} days of full access. If you continue, the plan is ${formatPrice(PLANS[0].price)} a month, whatever your portfolio size. If you do not, the workspace pauses — nothing is deleted without you asking.`,
  },
  {
    q: "How do you keep my portfolio private?",
    a: "Every query is scoped to your company, and row-level security in the database enforces the same rule independently. A document is opened through a short-lived signed link, never a permanent public URL.",
  },
]

export default function MarketingHome() {
  const plan = PLANS[0]

  return (
    <>
      {/* ── HERO ──────────────────────────────────────────────────────────
          The product is on screen before the claim is finished. The words
          sit over it, and it is cropped by the fold — so the page opens
          mid-work, the way a working week does.

          The product is darkened under a scrim before the copy goes over
          it. A light interface behind white type is unreadable, and the
          whole point of a dark canvas is that the type owns the page. */}
      <section className="relative overflow-hidden">
        <div className="m-bloom pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative">
          <div
            className="pointer-events-none absolute inset-x-0 top-[26%] z-0"
            aria-hidden="true"
          >
            <div className="mx-auto max-w-[1220px] [mask-image:linear-gradient(to_bottom,transparent,black_15%,black_86%,transparent)]">
              <div className="relative">
                <div className="absolute inset-0 z-10 bg-[#071f32]/82" />
                <div className="scale-[1.01] blur-[2px]">
                  <DashboardPreview />
                </div>
              </div>
            </div>
          </div>

          <div className="container-x relative z-10 pt-16 pb-[24rem] text-center sm:pt-20 lg:pt-28 lg:pb-[31rem]">
            <div className="mx-auto max-w-[900px]">
              <h1 className="text-[46px] font-medium leading-[0.95] tracking-[-0.045em] text-white sm:text-[68px] lg:text-[92px]">
                Never Chase{" "}
                <span className="text-[#34F5C5]">Rent Alone</span>
              </h1>
              <p className="mx-auto mt-8 max-w-[54ch] text-[16px] leading-8 text-white/60 sm:text-[18px]">
                Bower is the property workspace for landlords and agencies around the world. Your tenants pay the way they already do — and the month closes itself.
              </p>
              <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <MintButton href="/contact" size="lg">
                  Request a demo <ArrowRight className="size-4" />
                </MintButton>
                <GhostButton href="/auth/sign-up" size="lg">
                  Start your {TRIAL_DAYS}-day trial
                </GhostButton>
              </div>
              <p className="mt-9 text-[12.5px] text-white/55">
                M-Pesa paybill · STK prompts · Company-scoped · 0% of rent
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── THE NUMBERS ─────────────────────────────────────────────────
          One sentence at display size with the numbers inside it. Four
          stat cards would say the same thing and look like every other
          four stat cards. */}
      <BigStatement
        statement={
          <>
            Bring rent, leases and operations into{" "}
            <span className="text-[#34F5C5]">one connected workspace.</span>
          </>
        }
        notes={[
          {
            label: "Matched before anyone opens a statement",
            note: "Every paybill payment is matched to its tenancy automatically, so the ledger is right on the first look.",
          },
          {
            label: "One flat price a month",
            note: "Whatever the size of the portfolio. We never take a cut of what you collect.",
          },
          {
            label: "The lease that ends next, first",
            note: "Every lease ending in the next 60 days, surfaced before it becomes a vacancy.",
          },
          {
            label: "The same record for the whole team",
            note: "Manager, clerk and field agent working from one record at the same time.",
          },
        ]}
      />

      {/* ── THE TEAM ─────────────────────────────────────────────────────
          The half-and-half: the argument on the left with its parts in an
          accordion, the product on the right. */}
      <FeatureAccordion
        eyebrow="Your team"
        title="A workspace your whole team can trust."
        body="Bring the manager, the clerk and the field agent into one workspace. Roles decide who can change what, and the company calendar keeps every inspection and viewing on one page."
        cta={{ label: "Learn more", href: "/features/company-view" }}
        items={[
          {
            icon: CircleDollarSign,
            title: "Rent collection & reconciliation",
            detail: "Tenants pay the paybill or take a prompt. Every payment lands against the right tenancy, and the one that needs a human waits in one queue.",
          },
          {
            icon: Wrench,
            title: "Work orders that close",
            detail: "A leaking tap or a disputed deposit becomes a record with an owner, a priority and a next action — not a message nobody answers.",
          },
          {
            icon: CalendarClock,
            title: "Lease & document expiry",
            detail: "Sixty days of notice on every lease, forty-five on every document, surfaced before either becomes a loss.",
          },
          {
            icon: Users,
            title: "Company calendar & presence",
            detail: "Who is in the workspace right now, who is viewing which unit today, and what still needs an answer.",
          },
        ]}
        visual={
          <div className="relative">
            <div className="pointer-events-none absolute -inset-10 rounded-[40px] bg-[#34F5C5]/12 blur-3xl" aria-hidden="true" />
            <CompanyPreview className="relative w-full shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)]" />
          </div>
        }
      />

      {/* ── MONEY ─────────────────────────────────────────────────────── */}
      <section className="relative">
        <div className="container-x grid grid-cols-1 items-center gap-x-16 gap-y-12 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <NavyHeading
              eyebrow="Money in"
              title="Rent arrives. The record updates itself."
              intro="Tenants pay into your paybill or take a prompt on their phone. Bower reads the transaction, matches it to the tenancy and posts the receipt — then shows you what is still outstanding."
            />
            <ul className="mt-8 space-y-3">
              {[
                "Paybill and till numbers per property",
                "M-Pesa STK prompt for tenants who prefer it",
                "One queue for the payments that need a human match",
                "Arrears, receipts and net position in the same view",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14px] leading-6 text-white/70">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#34F5C5]" />
                  {item}
                </li>
              ))}
            </ul>
            <MintButton href="/features/rent-collection" className="mt-9">
              How rent collection works <ArrowRight className="size-4" />
            </MintButton>
          </div>
          <ReconciliationPreview className="shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)]" />
        </div>
      </section>

      {/* ── THE QUEUE ─────────────────────────────────────────────────── */}
      <section className="relative border-t border-white/10">
        <div className="container-x grid grid-cols-1 items-center gap-x-16 gap-y-12 py-20 lg:grid-cols-2 lg:py-28">
          <MaintenancePreview className="order-2 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)] lg:order-1" />
          <div className="order-1 lg:order-2">
            <NavyHeading
              eyebrow="The queue"
              title="Operations stop living in WhatsApp."
              intro="A leaking tap, a disputed deposit, a lease that ends next month — each one becomes a record with an owner, a priority and a next action. Nothing depends on someone remembering."
            />
            <ul className="mt-8 space-y-3">
              {[
                "Maintenance by priority, not by memory",
                "Lease expiry surfaced 60 days ahead",
                "Documents attached to the property and tenant",
                "Activity history you can actually audit",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14px] leading-6 text-white/70">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#34F5C5]" />
                  {item}
                </li>
              ))}
            </ul>
            <MintButton href="/features/maintenance" className="mt-9">
              See the maintenance workflow <ArrowRight className="size-4" />
            </MintButton>
          </div>
        </div>
      </section>

      {/* ── CAPABILITIES ──────────────────────────────────────────────── */}
      <section className="relative border-t border-white/10">
        <div className="container-x py-20 lg:py-28">
          <NavyHeading
            eyebrow="The platform"
            title="Everything a landlord does weekly, in one place."
            intro="Twelve workflows that share the same tenants, properties and money — so the numbers never disagree with the records."
          />
          <div className="mt-12">
            <NavyMatrix cells={capabilities} />
          </div>
          <div className="mt-12">
            <GhostButton href="/features">
              Every feature <ArrowRight className="size-4" />
            </GhostButton>
          </div>
        </div>
      </section>

      {/* ── PRICING ───────────────────────────────────────────────────── */}
      <section className="relative border-t border-white/10">
        <div className="container-x grid grid-cols-1 items-center gap-x-16 gap-y-12 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <NavyHeading
              eyebrow="Pricing"
              title="One price. No percentage of your rent."
              intro={`Start with ${TRIAL_DAYS} days of full access. After that it is ${formatPrice(plan.price)} a month — whether you manage three units or three hundred.`}
            />
            <ul className="mt-8 space-y-3">
              {[
                "Unlimited units and tenants",
                "No setup fee, no per-feature paywall",
                "Cancel from the workspace at any time",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14px] leading-6 text-white/70">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#34F5C5]" />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-9 flex flex-col gap-2.5 sm:flex-row">
              <MintButton href="/auth/sign-up">Start free</MintButton>
              <GhostButton href="/pricing">See the price</GhostButton>
            </div>
          </div>
          <div className="m-card p-8 lg:p-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
              {plan.name} plan
            </p>
            <p className="mt-5 text-[54px] font-medium leading-none tracking-[-0.045em] text-white">
              {formatPrice(plan.price)}
              <span className="ml-2 text-[14px] font-medium tracking-normal text-white/45">/ month</span>
            </p>
            <div className="mt-8 space-y-2.5 border-t border-white/10 pt-6">
              {plan.features.slice(0, 8).map((feature) => (
                <p key={feature} className="flex items-start gap-2.5 text-[13px] leading-5 text-white/65">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#34F5C5]" />
                  {feature}
                </p>
              ))}
            </div>
            <p className="mt-7 text-[12px] text-white/40">
              M-Pesa or card · billed monthly · cancel anytime
            </p>
          </div>
        </div>
      </section>

      {/* ── PRIVACY ─────────────────────────────────────────────────────
          The second light moment: a full-width white sheet rising out of
          the navy. Everything on it is something the database actually
          does — not a badge nobody can check. */}
      <PrivacySheet
        eyebrow="Built for privacy"
        statement="Security and privacy are top of mind for us. We are"
        strong="scoped by company at the database level"
        tail="and your tenants and your rent are never mixed with another company, and never used to train anything."
        items={[
          {
            icon: ShieldCheck,
            title: "Row-level security",
            body: "Every table carries its own company lock. A second lock, enforced by the database, not only by the app.",
          },
          {
            icon: KeyRound,
            title: "Short-lived signed links",
            body: "Opening a document mints a link that expires. There is no permanent public URL to leak.",
          },
          {
            icon: UserCheck,
            title: "Single-use invitations",
            body: "An invitation is a hashed, single-use token. It is never stored in plain text, and never logged.",
          },
          {
            icon: EyeOff,
            title: "Never training data",
            body: "A landlord's tenants and rent are not a dataset. They are not sold, and they are not used to train models.",
          },
        ]}
        cta={{ label: "Read the security page", href: "/security" }}
      />

      {/* ── FAQ ───────────────────────────────────────────────────────── */}
      <section className="relative">
        <FaqSplit
          eyebrow="Questions"
          title="Frequently asked questions"
          intro="Common questions asked about Bower, answered plainly."
          items={faqs}
        />
      </section>

      {/* ── CLOSING ───────────────────────────────────────────────────── */}
      <section className="relative border-t border-white/10">
        <ClosingLight
          eyebrow="Learn more"
          title="Learn more about Bower"
          body="Security and privacy are top of mind for you, so they are top of mind for us. Every company is scoped independently, every document link is signed and short-lived, and your data is never used to train anything."
          cta={{ label: "Request a demo", href: "/contact" }}
          secondary={{ label: "Read the security page", href: "/security" }}
          visual={<DashboardPreview className="shadow-[0_40px_90px_-40px_rgba(0,0,0,0.45)]" />}
        />
      </section>
    </>
  )
}
