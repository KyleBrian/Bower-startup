import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { detectCompanySchema } from "@/lib/company/schema"
import { CompanyBand } from "@/components/company/company-band"
import { CompanyNav } from "@/components/company/company-nav"
import { SchemaNotice } from "@/components/company/schema-notice"
import { NotificationBell } from "@/components/company/notification-bell"
import { ChatSurface } from "@/components/company/chat-surface"
import { Panel } from "@/components/dashboard/panel"

export const metadata: Metadata = {
  title: { absolute: "Bower" },
  description: "Where the team talks about the portfolio.",
}

/**
 * The chat surface.
 *
 * The fourth tab of the company workspace: People, Allocation, Chat,
 * Calendar. Chat is where the people who share the portfolio talk to
 * each other, and it is the only surface of the four that is a
 * conversation rather than a record.
 *
 * The page resolves the company and the viewer, and hands the surface
 * what it needs: the company, who is in it (the @ list), and what the
 * viewer is allowed to do. Every one of those permissions comes from
 * the matrix in `lib/company/permissions.ts`, so the screen and the
 * API can never disagree about who may write.
 */
export default async function ChatPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  // Chat needs its own tables, not the allocation ones: a database
  // with the workspace but without chat still gets a working
  // directory, and a database without chat is told exactly which patch
  // to run.
  const schema = await detectCompanySchema(supabase, { requireChat: true })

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
      console.error("[company/chat] could not resolve the workspace", e)
    }
  }

  if (!company || !viewer) {
    return (
      <div className="space-y-5">
        <CompanyBand companyName="Company" members={[]} departmentCount={0} />
        <CompanyNav />
        <Panel title="Chat">
          <p className="text-[13px] leading-6 text-muted-foreground">
            There is no workspace to chat in yet. Open People to set one up.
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

  const members = (bandMembers as any[]) ?? []

  return (
    <div className="space-y-5">
      <CompanyBand
        companyName={company.name}
        description="Where the team talks about the portfolio."
        members={members}
        departmentCount={new Set(members.map((m: any) => m.department).filter(Boolean)).size}
        viewerMember={viewer}
      >
        <NotificationBell companyId={company.id} userId={user.id} />
      </CompanyBand>

      <CompanyNav />

      <ChatSurface
        companyId={company.id}
        viewer={{
          id: viewer.id,
          name: viewer.name,
          role: viewer.role,
        }}
        members={members.map((row) => ({
          id: String(row.id),
          name: String(row.name),
        }))}
        canPost={can(viewer.role, "post_message")}
        canCreate={can(viewer.role, "create_channel")}
        canDeleteAny={can(viewer.role, "delete_any_message")}
      />
    </div>
  )
}
