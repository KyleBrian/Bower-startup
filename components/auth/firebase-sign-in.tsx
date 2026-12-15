"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { SignInAuthScreen } from "@firebase-oss/ui-react"
import type { User } from "firebase/auth"
import { establishFirebaseSession } from "@/lib/auth/firebase-browser-session"
import { safeNextPath } from "@/lib/auth/safe-next-path"
import { AuthDivider, GoogleAuthButton } from "@/components/auth/google-auth-button"

export function FirebaseSignIn() {
  const router = useRouter()
  const search = useSearchParams()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSignIn(user: User) {
    setPending(true)
    setError(null)
    try {
      const result = await establishFirebaseSession(user)
      if (!result.ok) throw new Error(result.message || "Firebase session could not be established.")
      router.replace(safeNextPath(search.get("next")))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not establish your Bower session.")
    } finally {
      setPending(false)
    }
  }

  return <div aria-busy={pending} className="auth-firebase">
    <GoogleAuthButton />
    <AuthDivider label="or sign in with email" />
    {error ? <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
    <SignInAuthScreen onSignIn={onSignIn} />
  </div>
}
