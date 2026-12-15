"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Contact,
  CreditCard,
  FileStack,
  FileText,
  GitMerge,
  Handshake,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Map,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Settings,
  ShieldAlert,
  Smartphone,
  StickyNote,
  Users,
  Wallet,
  Wrench,
} from "lucide-react"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { BrandMark, BrandWordmark } from "@/components/brand-mark"
import { useSidebarState } from "@/components/dashboard/sidebar-state"

type NavChild = { name: string; href: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }

type NavItem = {
  name: string
  href: string
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
  /** Sub-pages shown while the parent section is open. */
  children?: NavChild[]
}

type NavGroup = { label: string; items: NavItem[] }

const navGroups: NavGroup[] = [
  {
    label: "Portfolio",
    items: [
      { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { name: "Properties", href: "/dashboard/properties", icon: Building2 },
      { name: "Property map", href: "/dashboard/properties/map", icon: Map },
      { name: "Landlords", href: "/dashboard/landlords", icon: Handshake },
      { name: "Tenants", href: "/dashboard/tenants", icon: Users },
      { name: "Contacts", href: "/dashboard/contacts", icon: Contact },
    ],
  },
  {
    label: "Money",
    items: [
      { name: "Finances", href: "/dashboard/finances", icon: Wallet },
      { name: "Paybill", href: "/dashboard/paybill", icon: Smartphone },
      { name: "Reconciliation", href: "/dashboard/reconciliation", icon: GitMerge },
      { name: "Billing", href: "/dashboard/billing", icon: CreditCard },
    ],
  },
  {
    label: "Operations",
    items: [
      { name: "Maintenance", href: "/dashboard/maintenance", icon: Wrench },
      { name: "Quotations", href: "/dashboard/quotations", icon: ClipboardList },
      { name: "Damages", href: "/dashboard/damages", icon: ShieldAlert },
      { name: "Documents", href: "/dashboard/documents", icon: FileText },
      { name: "Notes", href: "/dashboard/notes", icon: StickyNote },
      { name: "Templates", href: "/dashboard/templates", icon: FileStack },
      { name: "Reports", href: "/dashboard/reports", icon: BarChart3 },
    ],
  },
  {
    label: "Organisation",
    items: [
      {
        name: "Company",
        href: "/dashboard/company",
        icon: Briefcase,
        children: [
          { name: "Allocation", href: "/dashboard/company/allocation", icon: Scale },
          { name: "Calendar", href: "/dashboard/company/calendar", icon: CalendarDays },
        ],
      },
      { name: "Settings", href: "/dashboard/settings", icon: Settings },
    ],
  },
]

const ALL_GROUPS = navGroups.map((group) => group.label)

interface SidebarProps {
  userEmail?: string
  userName?: string
  companyName?: string | null
}

function initials(name?: string | null, email?: string): string {
  const src = (name || email || "").trim()
  if (!src) return "?"
  return (
    src
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "?"
  )
}

function isActiveRoute(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** The group that owns the current route, so its section stays open. */
function activeGroupFor(pathname: string): string | null {
  for (const group of navGroups) {
    for (const item of group.items) {
      if (isActiveRoute(pathname, item.href)) return group.label
      if (item.children?.some((child) => isActiveRoute(pathname, child.href))) return group.label
    }
  }
  return null
}

function SidebarContent({
  userEmail,
  userName,
  companyName,
  collapsed = false,
  allowCollapse = true,
  onNavigate,
}: SidebarProps & {
  collapsed?: boolean
  allowCollapse?: boolean
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const { toggle } = useSidebarState()
  const [openGroups, setOpenGroups] = useState<string[]>(ALL_GROUPS)

  // Keep the section that owns the current page open as the route changes.
  useEffect(() => {
    const activeGroup = activeGroupFor(pathname)
    if (!activeGroup) return
    setOpenGroups((previous) => (previous.includes(activeGroup) ? previous : [...previous, activeGroup]))
  }, [pathname])

  const toggleGroup = (label: string) => {
    setOpenGroups((previous) =>
      previous.includes(label) ? previous.filter((entry) => entry !== label) : [...previous, label],
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-sidebar-border/70",
          collapsed ? "flex-col justify-center gap-0.5 py-2" : "justify-between px-5",
        )}
      >
        {collapsed ? (
          <Link
            href="/dashboard"
            aria-label="Bower — workspace home"
            className="rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark size={28} />
          </Link>
        ) : (
          <BrandWordmark
            href="/dashboard"
            size="md"
            subtitle={companyName || "Property operations"}
            showSubtitle
          />
        )}

        {allowCollapse ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggle}
            className={cn(
              "size-8 shrink-0 text-muted-foreground hover:text-foreground",
              collapsed && "size-7",
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </Button>
        ) : null}
      </div>

      <ScrollArea className="min-h-0 flex-1 px-3 pb-2">
        <nav aria-label="Dashboard navigation" className="flex flex-col gap-2.5 py-2">
          {navGroups.map((group, groupIndex) => {
            const open = collapsed || openGroups.includes(group.label)
            return (
              <div
                key={group.label}
                className={cn(
                  groupIndex > 0 && collapsed && "border-t border-sidebar-border/80 pt-2.5",
                )}
              >
                {collapsed ? (
                  <span className="sr-only">{group.label}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label)}
                    aria-expanded={open}
                    className="group flex w-full items-center justify-between rounded-md px-2.5 pb-1 pt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.13em] text-muted-foreground/70 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/60"
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={cn(
                        "size-3 transition-transform duration-150",
                        !open && "-rotate-90",
                      )}
                    />
                  </button>
                )}

                {open ? (
                  <div className="flex flex-col gap-px">
                    {group.items.map((item) => {
                      const active = isActiveRoute(pathname, item.href)
                      const childActive = item.children?.some((child) =>
                        isActiveRoute(pathname, child.href),
                      )
                      return (
                        <div key={item.name}>
                          <Link
                            href={item.href}
                            onClick={onNavigate}
                            aria-current={active ? "page" : undefined}
                            aria-label={collapsed ? item.name : undefined}
                            title={collapsed ? item.name : undefined}
                            className={cn(
                              "group relative flex items-center rounded-lg font-medium transition-colors duration-150",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/60",
                              collapsed
                                ? "mx-auto size-10 justify-center"
                                : "min-h-8 gap-2.5 px-2.5 py-1.5 text-[12.5px]",
                              active
                                ? "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary"
                                : "text-sidebar-foreground hover:bg-muted/70 hover:text-foreground",
                            )}
                          >
                            <item.icon
                              className={cn(
                                "shrink-0",
                                collapsed ? "size-[19px]" : "size-[17px]",
                                active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                              )}
                              strokeWidth={1.9}
                            />
                            {collapsed ? null : <span className="truncate">{item.name}</span>}
                          </Link>

                          {/* Sub-pages, only while the section is open. */}
                          {!collapsed && item.children?.length && (active || childActive) ? (
                            <div className="ml-[18px] mt-0.5 flex flex-col gap-0.5 border-l border-sidebar-border pl-2.5">
                              {item.children.map((child) => {
                                const childIsActive = isActiveRoute(pathname, child.href)
                                return (
                                  <Link
                                    key={child.name}
                                    href={child.href}
                                    onClick={onNavigate}
                                    aria-current={childIsActive ? "page" : undefined}
                                    className={cn(
                                      "relative flex min-h-8 items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors duration-150",
                                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/60",
                                      childIsActive
                                        ? "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary"
                                        : "text-sidebar-foreground hover:bg-muted/70 hover:text-foreground",
                                    )}
                                  >
                                    <child.icon
                                      className={cn(
                                        "size-4 shrink-0",
                                        childIsActive
                                          ? "text-primary"
                                          : "text-muted-foreground group-hover:text-foreground",
                                      )}
                                      strokeWidth={1.9}
                                    />
                                    <span className="truncate">{child.name}</span>
                                  </Link>
                                )
                              })}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )
          })}
        </nav>
      </ScrollArea>

      <div className="shrink-0 border-t border-sidebar-border p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/help"
              onClick={onNavigate}
              aria-label="Help and support"
              title="Help and support"
              className="grid size-10 place-items-center rounded-lg text-sidebar-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <LifeBuoy className="size-[18px] text-muted-foreground" strokeWidth={1.9} />
            </Link>
            <Avatar className="size-8 shrink-0">
              <AvatarFallback className="bg-secondary text-[11px] font-semibold text-primary">
                {initials(userName, userEmail)}
              </AvatarFallback>
            </Avatar>
            <SignOutButton
              ariaLabel="Sign out"
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="size-4" />
            </SignOutButton>
          </div>
        ) : (
          <>
            <Link
              href="/help"
              onClick={onNavigate}
              className="mb-2 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-sidebar-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <LifeBuoy className="size-[17px] text-muted-foreground" strokeWidth={1.9} />
              Help &amp; support
            </Link>

            <div className="flex items-center gap-2.5 rounded-xl bg-muted/50 p-2.5">
              <Avatar className="size-8 shrink-0">
                <AvatarFallback className="bg-secondary text-[11px] font-semibold text-primary">
                  {initials(userName, userEmail)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold leading-4 text-foreground">
                  {userName || companyName || "Your workspace"}
                </p>
                <p className="truncate text-[11px] leading-4 text-muted-foreground">{userEmail}</p>
              </div>
              <SignOutButton
                ariaLabel="Sign out"
                className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="size-4" />
              </SignOutButton>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function DashboardSidebar({ userEmail, userName, companyName }: SidebarProps) {
  const { collapsed } = useSidebarState()

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--bower-sidebar-w,264px)] border-r border-sidebar-border transition-[width] duration-200 ease-effect md:block">
      <SidebarContent
        userEmail={userEmail}
        userName={userName}
        companyName={companyName}
        collapsed={collapsed}
      />
    </aside>
  )
}

/** Mobile-only nav trigger used inside the workspace top bar. */
export function SidebarMobileTrigger({ userEmail, userName, companyName }: SidebarProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Open navigation"
        className="md:hidden"
        onClick={() => setOpen(true)}
      >
        <Menu className="size-5" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[280px] border-r border-border p-0">
          <SidebarContent
            userEmail={userEmail}
            userName={userName}
            companyName={companyName}
            allowCollapse={false}
            onNavigate={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </>
  )
}
