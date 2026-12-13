import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { detectCompanySchema } from "@/lib/company/schema"
import { CompanyBand } from "@/components/company/company-band"
import { Panel } from "@/components/dashboard/panel"
import { CompanyNav } from "@/components/company/company-nav"
import { AllocationBoard } from "@/components/company/allocation-board"
import { SchemaNotice } from "@/components/company/schema-notice"
import { NotificationBell } from "@/components/company/notification-bell"

export const metadata: Metadata = {
  title: { absolute: "Bower" },
  description: "Who is answerable for which landlord, and whether the load is fair.",
}

/**
 * The allocation surface.
 *
 * The company section used to list landlords on the People page,
 * with a free-text "manager" column that nobody maintained. This is
 * the answer to that: a landlord is assigned to a person, the
 * person has a capacity, and the two can be balanced.
 */
export default async function AllocationPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const schema = await detectCompanySchema(supabase, { requireAllocation: true })

  if (!schema.installed) {
    return (
      <div className="space-y-5">
        <CompanyBand companyName="Company" members={[]} departmentCount={0} />
        <CompanyNav />
        <SchemaNotice status={schema} />
      </div>
    )
  }

  let company: Awaited<ReturnType<typeof requireCompanyMember>>["company"] | null = null
  let viewer: Awaited<ReturnType<typeof requireCompanyMember>>["member"] | null = null

  try {
    const context = await requireCompanyMember(supabase, user.id)
    company = context.company
    viewer = context.member
  } catch (e) {
    if (!(e instanceof CompanyAuthError)) {
      console.error("[company/allocation] could not resolve the workspace", e)
    }
  }

  if (!company || !viewer) {
    return (
      <div className="space-y-5">
        <CompanyBand companyName="Company" members={[]} departmentCount={0} />
        <CompanyNav />
        <Panel title="Allocation">
          <p className="text-[13px] leading-6 text-muted-foreground">
            There is no workspace to allocate yet. Open People to set one up.
          </p>
        </Panel>
      </div>
    )
  }

  const { data: bandMembers } = await supabase
    .from("team_members")
    .select("id, company_id, user_id, name, email, role, avatar_url, department, job_title, phone, status, last_seen_at, invited_at, accepted_at")
    .eq("company_id", company.id)
    .eq("status", "active")

  return (
    <div className="space-y-5">
      <CompanyBand
        companyName={company.name}
        description="Who carries which portfolio, and whether the load is fair."
        members={(bandMembers as any[]) ?? []}
        departmentCount={new Set((bandMembers ?? []).map((m: any) => m.department).filter(Boolean)).size}
        viewerMember={viewer}
      >
        <NotificationBell companyId={company.id} userId={user.id} />
      </CompanyBand>

      <CompanyNav />

      <AllocationBoard canAssign={can(viewer.role, "assign_landlord")} />
    </div>
  )
}
