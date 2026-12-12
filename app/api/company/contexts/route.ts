import { NextResponse } from "next/server"
import { withAuth, dbError } from "@/lib/api"
import { listCompanyContexts } from "@/lib/company/auth"

/** Company workspaces available to the signed-in identity for property assignment. */
export const GET = withAuth(async (_request, { supabase, userId }) => {
  try {
    const contexts = await listCompanyContexts(supabase, userId)
    const workspaces = await Promise.all(contexts.map(async ({ company, member }) => {
      const { data: members, error: membersError } = await supabase
        .from("team_members")
        .select("id, name, email, role, status, accepted_at")
        .eq("company_id", company.id)
        .eq("status", "active")
        .not("accepted_at", "is", null)
        .order("name")

      if (membersError) throw membersError

      return {
        id: company.id,
        name: company.name,
        role: member.role,
        members: members ?? [],
      }
    }))

    return NextResponse.json({ workspaces })
  } catch (error) {
    return dbError("app/api/company/contexts/route.ts", error, 500)
  }
})
