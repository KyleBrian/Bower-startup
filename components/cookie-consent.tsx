"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"

const STORAGE_KEY = "bower_cookie_consent_v2"

/**
 * Pre-rebrand key. Preserve the existing banner dismissal during the rename:
 * read the old key once, copy it across, then remove it so visitors are not
 * unnecessarily shown the notice again.
 */
const LEGACY_STORAGE_KEY = "imanage_cookie_consent_v1"

type Consent = "all" | "essential" | null

function readConsent(): Consent {
  const current = window.localStorage.getItem(STORAGE_KEY) as Consent
  if (current) return current

  const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY) as Consent
  if (legacy) {
    window.localStorage.setItem(STORAGE_KEY, legacy)
    window.localStorage.removeItem(LEGACY_STORAGE_KEY)
    return legacy
  }
  return null
}

export function CookieConsent() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const bareRoute = pathname?.startsWith("/portal") || pathname?.startsWith("/sign")

  useEffect(() => {
    try {
      const stored = readConsent()
      if (!stored) {
        // Small delay so the bar does not slide in over the first paint.
        const t = setTimeout(() => setOpen(true), 1200)
        return () => clearTimeout(t)
      }
    } catch {
      // localStorage disabled: do not show the banner.
    }
  }, [])

  function persist(value: Exclude<Consent, null>) {
    try {
      window.localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // Storage unavailable: the choice still applies for this visit.
    }
    setOpen(false)
  }

  if (!open || bareRoute) return null

  return (
    <div
      role="dialog"
      aria-label="Cookie notice"
      className="fixed inset-x-2 bottom-2 z-50 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[440px]"
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-[0_18px_55px_-24px_rgba(0,0,0,0.45)] backdrop-blur sm:flex-row sm:items-start sm:gap-4">
        <p className="text-[12px] leading-[1.5] text-muted-foreground">
          We use essential browser storage to keep your session secure, remember your appearance and store your cookie
          notice choice. View our{" "}
          <Link href="/legal/cookies" className="font-medium text-primary underline underline-offset-4">
            Cookie Policy
          </Link>{" "}
          for more information.
        </p>
        <Button
          size="sm"
          onClick={() => persist("essential")}
          className="h-8 shrink-0 self-end rounded-lg bg-primary px-3 text-[12px] text-primary-foreground hover:bg-primary/90 sm:self-start"
        >
          Got it
        </Button>
      </div>
    </div>
  )
}
