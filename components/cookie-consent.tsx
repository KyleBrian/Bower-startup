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
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 px-5 py-5 shadow-[0_-18px_55px_-24px_hsl(var(--foreground)/0.35)] backdrop-blur sm:px-8"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-10">
        <p className="max-w-3xl text-sm leading-6 text-foreground">
          We use essential browser storage to keep your session secure, remember your appearance and store your cookie
          notice choice. View our{" "}
          <Link href="/legal/cookies" className="font-medium text-primary underline underline-offset-4">
            Cookie Policy
          </Link>{" "}
          for more information.
        </p>
        <div className="flex shrink-0 items-center justify-end gap-3">
          <Button
            size="sm"
            onClick={() => persist("essential")}
            className="rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Got it
          </Button>
        </div>
      </div>
    </div>
  )
}
