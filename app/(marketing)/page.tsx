import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  EyeOff,
  FileText,
  GitMerge,
  KeyRound,
  ShieldCheck,
  UserCheck,
  Wallet,
  Wrench,
} from "lucide-react"
import Link from "next/link"
import { PLANS, TRIAL_DAYS, formatPrice } from "@/lib/pricing"
import {
  BigStatement,
  ClosingLight,
  FaqSplit,
  FeatureRow,
  GhostButton,
  GlassButton,
  LightButton,
  MintButton,
  PrivacySheet,
  SectionIntro,
  StepList,
  TrustPanel,
  ValueColumns,
} from "@/components/marketing/letter"
import { ProofPanel } from "@/components/marketing/proof-panel"
import {
  DashboardPreview,
  MaintenancePreview,
  MpesaPromptPreview,
  ReconciliationPreview,
} from "@/components/marketing/product-preview"
import { CompanyPreview } from "@/components/marketing/company-preview"
import { RevealObserver } from "@/components/marketing/reveal-observer"

/**
 * The public site.
 *
 * Presentation follows the Proxera reference: a dark opening with a light
 * headline and the product on screen, then a light airy page with generous
 * spacing, light-weight headings with one bold word, white rounded cards
 * and 8px buttons. Every word, number and asset here is Bower's own.
 */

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
    title: "Leases and expiry",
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

export default function MarketingHome() {
  const plan = PLANS[0]

  return (
    <>
      <RevealObserver />
      {/* ── HERO ──────────────────────────────────────────────────────────
          Dark canvas, light-weight headline with one bold word, copy on the
          left and the product on the right. The phone sits over the
          dashboard the way the reference layout overlaps its devices. */}
      <section className="m-hero-dark relative overflow-hidden">
        <div className="m-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />

        <div className="container-x relative pb-24 pt-28 sm:pt-32 lg:pb-28 lg:pt-36">
          <div className="grid grid-cols-1 items-end gap-x-12 gap-y-12 lg:grid-cols-[0.92fr_1.08fr]">
            <div className="lg:pb-16">
              <h1 className="m-h1 max-w-[12ch] text-white anim-hero-in anim-hero-in-1">
                Your properties.
                <br />
                Your rent.
                <br />
                <strong>Connected.</strong>
              </h1>

              <p className="m-lead mt-6 max-w-[46ch] text-white/70 anim-hero-in anim-hero-in-2">
                Bower is the property workspace for landlords and agencies
                across Africa. Your tenants pay the way they already do — and
                the month closes itself.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center anim-hero-in anim-hero-in-3">
                <LightButton href="/auth/sign-up" size="lg">
                  Start your {TRIAL_DAYS}-day trial <ArrowRight className="size-4" />
                </LightButton>
                <GlassButton href="/contact" size="lg">
                  Request a demo
                </GlassButton>
              </div>

              <p className="mt-5 m-caption text-white/45 anim-hero-in anim-hero-in-3">
                {TRIAL_DAYS}-day trial · No card needed · 0% of rent
              </p>
            </div>

            <div className="relative anim-hero-in anim-hero-in-4">
              <div className="rounded-[20px] border border-white/10 bg-white p-2 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.75)] sm:p-3">
                <DashboardPreview />
              </div>
              <div className="absolute -bottom-14 right-3 hidden w-[188px] sm:block lg:-right-2 lg:w-[204px]">
                <MpesaPromptPreview className="shadow-[0_30px_60px_-25px_rgba(0,0,0,0.75)]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="bower-reveal">
      {/* ── TRUST ──────────────────────────────────────────────────────── */}
      <TrustPanel
        lead="Built for landlords and agencies in"
        accent="eight cities"
        tail="across Africa."
        marks={[
          { name: "Nairobi", code: "NR" },
          { name: "Mombasa", code: "MB" },
          { name: "Kisumu", code: "KS" },
          { name: "Nakuru", code: "NK" },
          { name: "Lagos", code: "LA" },
          { name: "Abuja", code: "AB" },
          { name: "Eldoret", code: "EL" },
          { name: "Nyeri", code: "NY" },
        ]}
      />

      </div>

      <div className="bower-reveal">
      {/* ── THE PROBLEM, IN THREE COLUMNS ──────────────────────────────── */}
      <ValueColumns
        title={
          <>
            The month gets messy fast. <strong>Bower puts it all in one place.</strong>
          </>
        }
        intro="Rent, tenants, leases, repairs and reports — one workspace that tells you what needs doing next."
        items={[
          {
            label: "One place",
            body: "Every property, tenant, lease, document and payment together.",
          },
          {
            label: "Before it is late",
            body: "Late rent, lease end dates and expiring documents, surfaced first.",
          },
          {
            label: "The month, closed",
            body: "Reconciliation, arrears and reports that agree with each other.",
          },
        ]}
      />

      </div>

      <div className="bower-reveal">
      {/* ── THE NUMBERS ───────────────────────────────────────────────── */}
      <BigStatement
        statement={
          <>
            Every payment matched to its tenancy.{" "}
            <strong className="text-[var(--m-green)]">0%</strong> of rent taken as fees.
            Every lease surfaced <strong className="text-[var(--m-green)]">60 days</strong>{" "}
            before it ends. Run it all from{" "}
            <strong className="text-[var(--m-green)]">one</strong> workspace.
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

      </div>

      <div className="bower-reveal">
      {/* ── CAPABILITIES ───────────────────────────────────────────────── */}
      <section className="relative">
        <div className="container-x py-20 lg:py-28">
          <SectionIntro
            eyebrow="Capabilities"
            title={
              <>
                Six things Bower does. <strong>Nothing it does not need.</strong>
              </>
            }
            intro="Each capability exists because it moves rent, a tenancy or a service record forward."
          />
          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map((cap) => {
              const Icon = cap.icon
              return (
                <Link
                  key={cap.title}
                  href={cap.href}
                  className="group block rounded-[18px] border border-border/60 bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-20px_rgba(12,20,17,0.22)]"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-[var(--m-clay-soft)] text-[var(--m-clay-strong)]">
                    <Icon className="size-[19px]" strokeWidth={1.9} />
                  </span>
                  <h3 className="mt-5 m-h3 font-semibold tracking-[-0.01em] text-ink">{cap.title}</h3>
                  <p className="mt-2 m-small leading-6 text-muted-foreground">{cap.body}</p>
                  <span className="mt-4 inline-flex items-center gap-1 m-caption font-semibold text-[var(--m-green)] group-hover:underline">
                    Learn more <ArrowRight className="size-3.5" />
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      </div>

      <div className="bower-reveal">
      {/* ── FOUR THINGS EVERY LANDLORD NEEDS ───────────────────────────── */}
      <section className="relative">
        <div className="container-x py-20 lg:py-28">
          <SectionIntro
            eyebrow="The platform"
            title={
              <>
                Four things every landlord needs. <strong>One workspace.</strong>
              </>
            }
            intro="Whether you have one property or fifty, Bower works the same. Each workflow shares the same tenants, properties and money — so the numbers never disagree with the records."
          />

          <div className="mt-12 space-y-4">
            <FeatureRow
              index="01"
              eyebrow="Everything in one place"
              title="One record for the whole team."
              body="Bring the manager, the clerk and the field agent into one workspace. Roles decide who can change what, and the company calendar keeps every inspection and viewing on one page."
              points={[
                "Manager, clerk and field agent on one record",
                "Roles decide who can change what",
                "Company calendar for inspections and viewings",
              ]}
              link={{ label: "See the team view", href: "/features/company-view" }}
              visual={<CompanyPreview />}
            />

            <FeatureRow
              index="02"
              eyebrow="Alerts before they cost you"
              title="Operations stop living in WhatsApp."
              body="A leaking tap, a disputed deposit, a lease that ends next month — each one becomes a record with an owner, a priority and a next action. Nothing depends on someone remembering."
              points={[
                "Maintenance by priority, not by memory",
                "Lease expiry surfaced 60 days ahead",
                "Documents attached to the property and tenant",
              ]}
              link={{ label: "See the maintenance workflow", href: "/features/maintenance" }}
              flip
              visual={<MaintenancePreview />}
            />

            <FeatureRow
              index="03"
              eyebrow="Rent, matched"
              title="Rent arrives. The record updates itself."
              body="Tenants pay into your paybill or take a prompt on their phone. Bower reads the transaction, matches it to the tenancy and posts the receipt — then shows you what is still outstanding."
              points={[
                "Paybill and till numbers per property",
                "M-Pesa STK prompt for tenants who prefer it",
                "One queue for the payments that need a human match",
              ]}
              link={{ label: "How rent collection works", href: "/features/rent-collection" }}
              visual={<ReconciliationPreview />}
            />

            <FeatureRow
              index="04"
              eyebrow="The month, closed"
              title="Reports the owner can read."
              body="Arrears, occupancy and net position in the same view. Every report is built from the same ledger the team works in, so the statement you send is the month you ran."
              points={[
                "Arrears by property and by tenant",
                "Occupancy and net position at a glance",
                "Owner-ready reports without a spreadsheet",
              ]}
              link={{ label: "See the reports", href: "/features/reports" }}
              flip
              visual={<DashboardPreview />}
            />
          </div>

          <div className="mt-10 flex justify-center">
            <GhostButton href="/features">
              Every feature <ArrowRight className="size-4" />
            </GhostButton>
          </div>
        </div>
      </section>

      </div>

      <div className="bower-reveal">
      {/* ── PROOF ─────────────────────────────────────────────────────── */}
      <ProofPanel />

      </div>

      <div className="bower-reveal">
      {/* ── STEPS ─────────────────────────────────────────────────────── */}
      <StepList
        eyebrow="Get started"
        title={
          <>
            Three steps to a <strong>closed month.</strong>
          </>
        }
        intro="No migration project, no training week. Most landlords are sending their first prompt the same day."
        items={[
          {
            title: "Add your portfolio",
            body: "Properties, tenants and leases import from CSV, or add your first one by hand. Larger portfolios get help from us.",
          },
          {
            title: "Set your paybill",
            body: "Assign a paybill or till number to each property. Tenants pay the way they already do — nothing to install.",
          },
          {
            title: "Let the month close",
            body: "Payments match themselves, reminders go out, and the report is ready. You step in only for the few that need a human.",
          },
        ]}
        cta={{ label: "Start free today", href: "/auth/sign-up" }}
      />

      </div>

      <div className="bower-reveal">
      {/* ── PRICING ───────────────────────────────────────────────────── */}
      <section className="relative">
        <div className="container-x grid grid-cols-1 items-center gap-x-14 gap-y-10 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <SectionIntro
              align="left"
              eyebrow="Pricing"
              title={
                <>
                  One price. <strong>No percentage</strong> of your rent.
                </>
              }
              intro={`Start with ${TRIAL_DAYS} days of full access. After that it is ${formatPrice(plan.price)} a month — whether you manage three units or three hundred.`}
            />
            <ul className="mt-7 space-y-3">
              {[
                "Unlimited units and tenants",
                "No setup fee, no per-feature paywall",
                "Cancel from the workspace at any time",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 m-body leading-6 text-ink/80">
                  <span className="mt-1 grid size-4 shrink-0 place-items-center rounded-full bg-[var(--m-clay)] text-ink">
                    <Check className="size-2.5" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <MintButton href="/auth/sign-up">Start free</MintButton>
              <GhostButton href="/pricing">See the price</GhostButton>
            </div>
          </div>

          <div className="rounded-[22px] border border-border/60 bg-white p-7 sm:p-9">
            <div className="flex items-center justify-between gap-3">
              <p className="m-micro text-muted-foreground">{plan.name} plan</p>
              <span className="rounded-md bg-[var(--m-clay)] px-2.5 py-1 m-caption font-semibold text-ink">
                {TRIAL_DAYS}-day trial
              </span>
            </div>
            <p className="mt-5 m-price text-ink">
              {formatPrice(plan.price)}
              <span className="ml-2 m-body font-normal tracking-normal text-muted-foreground">/ month</span>
            </p>
            <div className="mt-7 grid grid-cols-1 gap-2.5 border-t border-border pt-6 sm:grid-cols-2">
              {plan.features.slice(0, 8).map((feature) => (
                <p key={feature} className="flex items-start gap-2.5 m-small leading-5 text-ink/75">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--m-green)]" />
                  {feature}
                </p>
              ))}
            </div>
            <p className="mt-6 m-caption text-muted-foreground">
              M-Pesa or card · billed monthly · cancel anytime
            </p>
          </div>
        </div>
      </section>

      </div>

      <div className="bower-reveal">
      {/* ── PRIVACY ───────────────────────────────────────────────────── */}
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

      </div>

      <div className="bower-reveal">
      {/* ── FAQ ───────────────────────────────────────────────────────── */}
      <section className="relative">
        <FaqSplit
          eyebrow="Questions"
          title="Property software questions, answered."
          intro="Common questions asked about Bower, answered plainly."
          items={faqs}
        />
      </section>

      </div>

      <div className="bower-reveal">
      {/* ── CLOSING ───────────────────────────────────────────────────── */}
      <section className="relative">
        <ClosingLight
          eyebrow="Learn more"
          title="Run the month from one calm place."
          body="Security and privacy are top of mind for you, so they are top of mind for us. Every company is scoped independently, every document link is signed and short-lived, and your data is never used to train anything."
          cta={{ label: "Request a demo", href: "/contact" }}
          secondary={{ label: "Read the security page", href: "/security" }}
          visual={<DashboardPreview />}
        />
      </section>
      </div>
    </>
  )
}
