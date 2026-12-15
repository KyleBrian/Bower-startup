"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { motion } from "motion/react"
import { Building2, LayoutDashboard, Wallet, Wrench } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * The phone tab bar.
 *
 * On a phone the sidebar is a sheet behind a menu button, so every move
 * between the four screens people use most costs two taps. The tab bar
 * puts those four screens one tap away and leaves the sheet for the rest.
 */

const tabs = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "Properties", href: "/dashboard/properties", icon: Building2 },
  { name: "Finances", href: "/dashboard/finances", icon: Wallet },
  { name: "Maintenance", href: "/dashboard/maintenance", icon: Wrench },
]

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function MobileTabBar() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="grid grid-cols-4">
        {tabs.map((tab) => {
          const active = isActive(pathname, tab.href)
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="mobile-tab-active"
                  className="absolute inset-x-4 top-0 h-[2px] rounded-full bg-primary"
                  transition={{ type: "spring", stiffness: 480, damping: 38 }}
                />
              ) : null}
              <tab.icon className="size-5" strokeWidth={1.9} />
              {tab.name}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
