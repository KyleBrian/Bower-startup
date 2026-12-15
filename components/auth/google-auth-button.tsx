"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth"
import { GoogleLogo } from "@firebase-oss/ui-react"
import { getFirebaseAuth } from "@/lib/firebase/client"
import { establishFirebaseSession } from "@/lib/auth/firebase-browser-session"
import { safeNextPath } from "@/lib/auth/safe-next-path"

/** Errors the user caused on purpose: show nothing, they already know. */
const SILENT_CODES = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request"])

const MESSAGES: Record<string, string> = {
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.",
  "auth/operation-not-allowed": "Google sign-in is not enabled for this project yet.",
  "auth/unauthorized-domain": "This address is not allowed for Google sign-in. Add it in the Firebase console.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/account-exists-with-different-credential":
    "An account already uses this email with a password. Sign in with your email and password instead.",
  "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
}

function messageFor(cause: unknown) {
  const code = (cause as { code?: string })?.code ?? ""
  if (SILENT_CODES.has(code)) return null
  if (MESSAGES[code]) return MESSAGES[code]
  return cause instanceof Error && cause.message
    ? cause.message
    : "Google sign-in did not finish. Please try again."
}

export function GoogleAuthButton({ label = "Continue with Google" }: { label?: string }) {
  const router = useRouter()
  const search = useSearchParams()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onClick() {
    setPending(true)
    setError(null)
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: "select_account" })
      const credential = await signInWithPopup(getFirebaseAuth(), provider)
      const result = await establishFirebaseSession(credential.user)
      if (!result.ok) throw new Error(result.message || "Could not establish your Bower session.")
      router.replace(safeNextPath(search.get("next")))
    } catch (cause) {
      const message = messageFor(cause)
      if (message) setError(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      {error ? (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-busy={pending}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#d9ded9] bg-white px-4 text-[15px] font-medium text-[#151b17] transition-colors hover:border-[#b9c6bd] hover:bg-[#f7faf7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17624a] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoogleLogo className="h-[18px] shrink-0" style={{ width: 18, height: 18 }} aria-hidden="true" />
        <span className="whitespace-nowrap">{pending ? "Connecting to Google…" : label}</span>
      </button>
    </div>
  )
}

/** Thin rule with a label, used between the Google button and the email form. */
export function AuthDivider({ label = "or" }: { label?: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[#687069]">
      <span aria-hidden="true" className="h-px flex-1 bg-[#e3e8e3]" />
      {label}
      <span aria-hidden="true" className="h-px flex-1 bg-[#e3e8e3]" />
    </div>
  )
}
