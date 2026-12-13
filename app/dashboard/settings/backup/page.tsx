import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { listBackups } from "@/lib/backup"
import { APP_VERSION } from "@/lib/system"
import { BackupManager } from "@/components/backup-manager"
import { PageHeader } from "@/components/dashboard/page-header"

export const dynamic = "force-dynamic"
export const metadata = {
  title: { absolute: "Bower" },
  description: "Create a private copy of your workspace or restore from a previous backup.",
}

export default async function BackupPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const [backups, scheduleResult, runResult] = await Promise.all([
    listBackups(user.id),
    supabase.from("user_profiles")
      .select("auto_backup, auto_backup_frequency")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("backup_runs")
      .select("status, finished_at, error_message")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const initialSchedule = {
    enabled: scheduleResult.data?.auto_backup ?? false,
    frequency: (scheduleResult.data?.auto_backup_frequency ?? "weekly") as "daily" | "weekly" | "monthly",
  }

  const initialRun = runResult.data ?? null

  return (
    <div className="space-y-5">
      <PageHeader
        title="Backup & restore"
        eyebrow="Settings"
        description="Export or restore workspace data."
      />

      <BackupManager initialBackups={backups} initialSchedule={initialSchedule} initialRun={initialRun} appVersion={APP_VERSION} />
    </div>
  )
}
