import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { PulseStrip, type PulseMetric } from "@/components/dashboard/pulse-strip"
import { Panel } from "@/components/dashboard/panel"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { detectCompanySchema } from "@/lib/company/schema"
import { loadsFor } from "@/lib/company/allocation"
import { CompanyBand } from "@/components/company/company-band"
import { CompanyDirectory } from "@/components/company/company-directory"
import { CompanyNav } from "@/components/company/company-nav"
import { CreateWorkspaceCard } from "@/components/company/create-workspace-card"
import { SchemaNotice } from "@/components/company/schema-notice"
import { NotificationBell } from "@/components/company/notification-bell"

export const metadata: Metadata = {
  title: { absolute: "Bower" },
  description: "Your team, your landlords and the portfolio you run together.",
}

/**
 * The company workspace — the People surface.
 *
 * Three things happen here, in order, and each one used to be
 * something else:
 *
 *   1. THE SCHEMA CHECK. If the company tables are not installed,
 *      this page says so and names the patch. It used to say "your
 *      workspace is not ready" and link to Settings, which is how a
 *      database problem ended up looking like a settings problem.
 *
 *   2. THE WORKSPACE. If there is no company, the page creates one,
 *      here, in one field. It used to send people to a Settings page
 *      with seven tabs and no tab called "company".
 *
 *   3. THE PEOPLE. The directory, with the team's workload on it, so
 *      a person is not just a name but a capacity.
 *
 * The landlords moved to /dashboard/company/allocation. A list of
 * landlords with nobody attached to them was never the point of the
 * company section; who carries what is.
 */
export default async function CompanyPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  /* 1. Is the company schema installed? ------------------------------- */
  const schema = await detectCompanySchema(supabase)

  if (!schema.installed) {
    return (
      <div className="space-y-5">
        <CompanyBand
          companyName="Company"
          description="Your team, the landlords you look after and the portfolio you run together."
          members={[]}
          departmentCount={0}
        />
        <CompanyNav />
        <SchemaNotice status={schema} />
      </div>
    )
  }

  /* 2. Resolve the workspace ------------------------------------------ */
  let company: Awaited<ReturnType<typeof requireCompanyMember>>["company"] | null = null
  let viewer: Awaited<ReturnType<typeof requireCompanyMember>>["member"] | null = null
  let failure: CompanyAuthError | null = null

  try {
    const context = await requireCompanyMember(supabase, user.id)
    company = context.company
    viewer = context.member
  } catch (e) {
    if (e instanceof CompanyAuthError) {
      failure = e
    } else {
      console.error("[company/page] could not resolve the workspace", e)
    }
  }

  if (!company || !viewer) {
    // A pending invitation means somebody has already invited this
    // account — creating a second workspace would be wrong.
    const { data: pending } = await supabase
      .from("company_invitations")
      .select("id, company_id, email, status, expires_at")
      .eq("email", (user.email ?? "").toLowerCase())
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)

    const invitation = (pending as any[])?.[0]

    if (invitation) {
      const { data: invitedCompany } = await supabase
        .from("companies")
        .select("name")
        .eq("id", invitation.company_id)
        .maybeSingle()

      return (
        <div className="space-y-5">
          <CompanyBand
            companyName="Company"
            description="Your team, the landlords you look after and the portfolio you run together."
            members={[]}
            departmentCount={0}
          />
          <CompanyNav />
          <Panel title="You have an invitation waiting">
            <p className="max-w-prose text-[13px] leading-6 text-muted-foreground">
              Somebody has invited 
              <span className="font-medium text-foreground">
                {(invitedCompany as any)?.name ?? "your company"}
              </span>
              {` to this account. Open the invitation link from your email to join — it is single use and expires in seven days. If the link has expired, ask your administrator to send another.`}
            </p>
          </Panel>
        </div>
      )
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("company_name")
      .eq("user_id", user.id)
      .maybeSingle()

    return (
      <div className="space-y-5">
        <CompanyBand
          companyName="Company"
          description="Your team, the landlords you look after and the portfolio you run together."
          members={[]}
          departmentCount={0}
        />
        <CompanyNav />
        <CreateWorkspaceCard suggestedName={(profile as any)?.company_name ?? null} />
      </div>
    )
  }

  /* 3. The people ------------------------------------------------------ */
  // Allocation is an optional layer. Keep the directory usable if the
  // allocation patch has not yet been installed on this database.
  const allocationSchema = await detectCompanySchema(supabase, { requireAllocation: true })
  const allocationReady = allocationSchema.installed

  const canInvite = can(viewer.role, "invite_members")
  const canManage = can(viewer.role, "change_member")

  const { data: membersData } = await supabase
    .from("team_members")
    .select(
      allocationReady
        ? "id, company_id, user_id, name, email, role, avatar_url, department, job_title, phone, status, last_seen_at, invited_at, accepted_at, capacity_units"
        : "id, company_id, user_id, name, email, role, avatar_url, department, job_title, phone, status, last_seen_at, invited_at, accepted_at",
    )
    .eq("company_id", company.id)
    .eq("status", "active")
    .order("name")

  const members = (membersData as any[]) ?? []
  let landlords: any[] = []
  let assignments: any[] = []

  if (allocationReady) {
    const [landlordsResult, assignmentsResult] = await Promise.all([
      supabase
        .from("managed_landlords")
        .select("id, name, units, revenue_share, status")
        .eq("company_id", company.id)
        .order("name"),
      supabase
        .from("landlord_assignments")
        .select("id, landlord_id, member_id, role")
        .eq("company_id", company.id),
    ])

    if (landlordsResult.error) console.error("[company/page] could not load landlords", landlordsResult.error)
    if (assignmentsResult.error) console.error("[company/page] could not load assignments", assignmentsResult.error)
    landlords = (landlordsResult.data as any[]) ?? []
    assignments = (assignmentsResult.data as any[]) ?? []
  }

  const loads = loadsFor(
    members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      status: m.status,
      capacity_units: m.capacity_units ?? null,
    })),
    assignments,
    landlords.map((l) => ({ id: l.id, name: l.name, units: l.units })),
  )

  const totalUnits = landlords.reduce((sum: number, l: any) => sum + Number(l.units || 0), 0)
  const overCapacity = [...loads.values()].filter((load) => load.overCapacity).length
  const unowned = landlords.filter(
    (landlord: any) =>
      !assignments.some((a) => a.landlord_id === landlord.id && a.role === "lead"),
  ).length

  // Six metrics, so the strip divides cleanly: two on a phone, three on a
  // tablet, six on a desktop. Five leaves a hole in the last row.
  const departments = new Set(members.map((m) => m.department).filter(Boolean)).size

  const metrics: PulseMetric[] = [
    { label: "Team", value: members.length, hint: "with access" },
    ...(allocationReady ? [
      { label: "Landlords", value: landlords.length, hint: "under management" },
      { label: "Units", value: totalUnits, hint: "carried" },
      { label: "Unowned", value: unowned, hint: unowned === 0 ? "all held" : "need an owner" },
      { label: "Over capacity", value: overCapacity, hint: overCapacity === 0 ? "the load is fair" : "carrying too much" },
    ] : []),
    { label: "Departments", value: departments, hint: departments === 0 ? "no departments set" : "across the team" },
  ]

  return (
    <div className="space-y-5">
      <CompanyBand
        companyName={company.name}
        description="Your team, the landlords you look after and the portfolio you run together."
        members={members}
        departmentCount={departments}
        viewerMember={viewer}
      >
        <NotificationBell companyId={company.id} userId={user.id} />
      </CompanyBand>

      <CompanyNav />

      <PulseStrip metrics={metrics} />

      {!allocationReady ? <SchemaNotice status={allocationSchema} /> : null}

      <CompanyDirectory
        initialMembers={members}
        companyName={company.name}
        viewerRole={viewer.role}
        viewerUserId={viewer.user_id ?? user.id}
        canInvite={canInvite}
        canManage={canManage}
        totalMembers={members.length}
      />
    </div>
  )
}
