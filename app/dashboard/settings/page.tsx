import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { Archive, Bell, Database, Download, Shield, SlidersHorizontal, User, Users } from "lucide-react"
import { redirect } from "next/navigation"
import { PageHeader } from "@/components/dashboard/page-header"
import { Panel } from "@/components/dashboard/panel"
import { StatusPill } from "@/components/dashboard/status-pill"
import { AccountingExport } from "@/components/accounting-export"
import { SmsSettingsCard } from "@/components/sms-settings-card"
import { ChangePasswordForm } from "@/components/settings/change-password-form"
import { SignOutAllDevicesButton } from "@/components/settings/sign-out-all-devices-button"
import {
  updateProfile,
  updatePreferences,
  updateNotifications,
} from "@/lib/actions/settings"

export const dynamic = "force-dynamic"

const tabTriggerClass =
  "group flex min-h-[58px] w-[190px] shrink-0 items-center justify-start gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium text-muted-foreground transition-all hover:bg-muted/60 hover:text-foreground data-[state=active]:bg-primary/[0.07] data-[state=active]:text-foreground data-[state=active]:shadow-none md:w-full"

export default async function SettingsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()

  // Some queries hit tables that may not exist yet on a partial install.
  // Wrap each in try/catch so a missing table doesn't take down the page.
  const safeQuery = async <T,>(fn: () => Promise<{ data: T | null }>): Promise<T | null> => {
    try { return (await fn()).data } catch { return null }
  }

  const company = await safeQuery<{ name: string }>(() =>
    supabase.from("companies").select("name").eq("owner_id", user.id).maybeSingle(),
  )
  const workspaceName = company?.name || profile?.company_name || ""
  const notificationPreferences = (profile?.notification_preferences as Record<string, boolean> | null) || {}

  const [propertiesCount, tenantsCount, paymentsCount] = await Promise.all([
    supabase.from("properties").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("tenants").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("rent_payments").select("id", { count: "exact", head: true }).eq("user_id", user.id),
  ])

  const notificationRows = [
    {
      name: "rent_alerts",
      title: "Rent payment alerts",
      description: "When rent falls due or a payment is received.",
      enabled: notificationPreferences.rent_alerts ?? true,
    },
    {
      name: "maintenance_alerts",
      title: "Maintenance requests",
      description: "New work orders raised by tenants.",
      enabled: notificationPreferences.maintenance_alerts ?? true,
    },
    {
      name: "lease_alerts",
      title: "Lease expiry warnings",
      description: "Thirty days before a lease ends.",
      enabled: notificationPreferences.lease_alerts ?? true,
    },
    {
      name: "financial_reports",
      title: "Monthly reports",
      description: "A financial summary at the close of each month.",
      enabled: notificationPreferences.financial_reports ?? false,
    },
  ]

  const workspaceCounts = [
    { label: "Properties", value: propertiesCount.count || 0 },
    { label: "Tenants", value: tenantsCount.count || 0 },
    { label: "Payment records", value: paymentsCount.count || 0 },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        eyebrow="Workspace"
        description="The details and controls behind how you run Bower."
      />

      <Tabs defaultValue="profile" orientation="vertical" className="space-y-4">
        <div className="grid gap-5 md:grid-cols-[232px_minmax(0,1fr)] md:items-start">
        <div className="rounded-2xl border border-border/70 bg-card p-2 md:sticky md:top-24">
        <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">Your settings</p>
        <TabsList className="flex h-auto w-full flex-row items-stretch gap-1 overflow-x-auto rounded-none border-0 bg-transparent p-0 md:flex-col md:overflow-visible">
          <TabsTrigger value="profile" className={tabTriggerClass}>
            <User className="size-4" />
            <span className="flex min-w-0 flex-col items-start gap-0.5"><span>Profile & workspace</span><span className="text-[11px] font-normal text-muted-foreground">Identity and organisation</span></span>
          </TabsTrigger>
          <TabsTrigger value="preferences" className={tabTriggerClass}>
            <SlidersHorizontal className="size-4 shrink-0" />
            <span className="flex min-w-0 flex-col items-start gap-0.5"><span>Preferences</span><span className="text-[11px] font-normal text-muted-foreground">Currency, dates and time</span></span>
          </TabsTrigger>
          <TabsTrigger value="notifications" className={tabTriggerClass}>
            <Bell className="size-4" />
            <span className="flex min-w-0 flex-col items-start gap-0.5"><span>Notifications</span><span className="text-[11px] font-normal text-muted-foreground">Email and SMS updates</span></span>
          </TabsTrigger>
          <TabsTrigger value="security" className={tabTriggerClass}>
            <Shield className="size-4" />
            <span className="flex min-w-0 flex-col items-start gap-0.5"><span>Security</span><span className="text-[11px] font-normal text-muted-foreground">Password and sessions</span></span>
          </TabsTrigger>
          <TabsTrigger value="data" className={tabTriggerClass}>
            <Database className="size-4" />
            <span className="flex min-w-0 flex-col items-start gap-0.5"><span>Data & exports</span><span className="text-[11px] font-normal text-muted-foreground">Records and accounting</span></span>
          </TabsTrigger>
</TabsList>
        <div className="mt-3 space-y-1 border-t border-border/70 pt-3">
          <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">Workspace</p>
          <Link href="/dashboard/company" className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
            <Users className="size-4 shrink-0" />
            <span className="flex min-w-0 flex-col gap-0.5"><span>Team & access</span><span className="text-[11px] font-normal text-muted-foreground">Members, roles and workload</span></span>
          </Link>
          <Link href="/dashboard/settings/backup" className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
            <Archive className="size-4 shrink-0" />
            <span className="flex min-w-0 flex-col gap-0.5"><span>Backup & restore</span><span className="text-[11px] font-normal text-muted-foreground">Protect workspace data</span></span>
          </Link>
        </div>
        </div>

        <div className="min-w-0 space-y-4">
        <TabsContent value="profile" className="mt-0">
          <Panel title="Profile & workspace" description="The information people see when they work with you.">
            <form action={updateProfile} className="space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div className="md:col-span-2 border-b border-border/70 pb-2">
                  <p className="text-[13px] font-semibold text-foreground">Personal details</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Your name and direct contact information.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="full_name">Full name</Label>
                  <Input
                    id="full_name"
                    name="full_name"
                    defaultValue={profile?.full_name || ""}
                    placeholder="e.g. Wanjiku Kamau"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    type="email"
                    defaultValue={user.email || ""}
                    disabled
                    className="bg-muted"
                  />
                  <p className="text-[11px] leading-4 text-muted-foreground">Email cannot be changed here.</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone number</Label>
                  <Input
                    id="phone"
                    name="phone"
                    defaultValue={profile?.phone || ""}
                    placeholder="+254 700 000 000"
                  />
                </div>

                <div className="md:col-span-2 border-b border-border/70 pb-2 pt-2">
                  <p className="text-[13px] font-semibold text-foreground">Workspace identity</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">The organisation name and address used across your workspace.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="company_name">Workspace name</Label>
                  <Input
                    id="company_name"
                    name="company_name"
                    defaultValue={workspaceName}
                    placeholder="e.g. Wangari Properties"
                    required
                  />
                  <p className="text-[11px] leading-4 text-muted-foreground">
                    Shown in the sidebar and on every report.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="city">City</Label>
                  <Input id="city" name="city" defaultValue={profile?.city || ""} placeholder="Nairobi" />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="county">County</Label>
                  <Input id="county" name="county" defaultValue={profile?.county || ""} placeholder="Nairobi County" />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    name="address"
                    defaultValue={profile?.address || ""}
                    placeholder="Street, building, floor"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                <p className="text-[11px] text-muted-foreground">Changes are visible to your team immediately.</p>
                <Button type="submit" size="sm" className="rounded-lg">
                  Save changes
                </Button>
              </div>
            </form>
          </Panel>
        </TabsContent>

        <TabsContent value="preferences" className="mt-0">
          <Panel title="Regional preferences" description="Set the defaults Bower uses when showing amounts, dates and local times.">
            <form action={updatePreferences} className="space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="currency">Default currency</Label>
                  <Select name="currency" defaultValue={profile?.currency || "KES"}>
                    <SelectTrigger id="currency" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="KES">Kenyan Shilling (KES)</SelectItem>
                      <SelectItem value="USD">US Dollar (USD)</SelectItem>
                      <SelectItem value="EUR">Euro (EUR)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="date_format">Date format</Label>
                  <Select name="date_format" defaultValue={profile?.date_format || "DD/MM/YYYY"}>
                    <SelectTrigger id="date_format" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                      <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                      <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="timezone">Timezone</Label>
                  <Select name="timezone" defaultValue={profile?.timezone || "Africa/Nairobi"}>
                    <SelectTrigger id="timezone" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Africa/Nairobi">East Africa Time (EAT)</SelectItem>
                      <SelectItem value="UTC">UTC</SelectItem>
                      <SelectItem value="America/New_York">Eastern Time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                <p className="text-[11px] text-muted-foreground">Used on every amount, receipt and due date.</p>
                <Button type="submit" size="sm" className="rounded-lg">
                  Save preferences
                </Button>
              </div>
            </form>
          </Panel>
        </TabsContent>

        <TabsContent value="notifications" className="mt-0 space-y-4">
          <Panel title="Notifications" description="Choose what reaches you, and nothing else.">
            <form action={updateNotifications} className="space-y-5">
              <div className="space-y-2">
                {notificationRows.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/60 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <Label htmlFor={item.name} className="text-[13px] font-medium">
                        {item.title}
                      </Label>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{item.description}</p>
                    </div>
                    <Switch id={item.name} name={item.name} defaultChecked={item.enabled} />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                <p className="text-[11px] text-muted-foreground">Email delivery, sent to {user.email}.</p>
                <Button type="submit" size="sm" className="rounded-lg">
                  Update notifications
                </Button>
              </div>
            </form>
          </Panel>

          <Panel title="SMS reminders" description="For tenants who have no email address">
            <SmsSettingsCard />
          </Panel>
        </TabsContent>

        <TabsContent value="security" className="mt-0">
          <Panel title="Security" description="Password, account protection and active sessions.">
            <ChangePasswordForm />

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
              <div>
                <p className="text-[13px] font-medium text-foreground">Account protection</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  Sign-in and stored data are encrypted in transit and at rest.
                </p>
              </div>
              <StatusPill tone="success" dot>
                Protected
              </StatusPill>
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[13px] font-medium text-foreground">Active sessions</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  Sign out everywhere if you no longer trust a device.
                </p>
              </div>
              <SignOutAllDevicesButton />
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="data" className="mt-0">
          <Panel title="Workspace data" description="Understand your records and take them with you when needed.">
            <div className="grid grid-cols-3 divide-x divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-background/60">
              {workspaceCounts.map((item) => (
                <div key={item.label} className="px-3 py-4 text-center">
                  <p className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular text-foreground">
                    {item.value}
                  </p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">{item.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-foreground">Export data</p>
                <p className="mt-0.5 max-w-lg text-xs leading-5 text-muted-foreground">
                  A snapshot of properties, tenants, payments, expenses, maintenance, notes and documents.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="rounded-lg bg-card">
                  <a href="/api/export?format=json" download>
                    <Download className="size-3.5" />
                    Download JSON
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="rounded-lg bg-card">
                  <a href="/api/export?format=csv" download>
                    <Download className="size-3.5" />
                    Download CSV
                  </a>
                </Button>
              </div>
            </div>

            <div className="mt-5 border-t border-border/70 pt-4">
              <p className="text-[13px] font-medium text-foreground">Accounting export</p>
              <p className="mb-3 mt-0.5 max-w-lg text-xs leading-5 text-muted-foreground">
                Balanced double-entry journal for an accountant, ready for Xero or QuickBooks.
              </p>
              <AccountingExport />
            </div>
          </Panel>
        </TabsContent>
        </div>
        </div>
      </Tabs>

      <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-2 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground/70">Bower</span>
        <span aria-hidden>·</span>
        <span>© {new Date().getFullYear()}</span>
        <span aria-hidden>·</span>
        <a
          href="https://www.linkedin.com/in/brian-kiarie-00b3a3391"
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-2 hover:text-primary hover:underline"
        >
          Brian Kiarie
        </a>
        <span aria-hidden>·</span>
        <a
          href="https://github.com/Knighty7-ciper"
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-2 hover:text-primary hover:underline"
        >
          GitHub
        </a>
      </footer>
    </div>
  )
}
