"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { SignUpAuthScreen } from "@firebase-oss/ui-react"
import { sendEmailVerification, signOut, type User } from "firebase/auth"
import { getFirebaseAuth } from "@/lib/firebase/client"
import { AuthDivider, GoogleAuthButton } from "@/components/auth/google-auth-button"

export function FirebaseSignUp() {
  const router = useRouter()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function onSignUp(user: User) {
    setError(null)
    try {
      await sendEmailVerification(user, {
        url: window.location.origin + "/auth/login?verified=true",
      })
      await signOut(getFirebaseAuth())
      setMessage("Account created. Check your email for a verification link, then sign in.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send the verification email.")
    }
  }

  return <div className="auth-firebase">
    {/* Google already verifies the email address, so this path signs in at once. */}
    <GoogleAuthButton label="Sign up with Google" />
    <AuthDivider label="or sign up with email" />
    {message ? <div role="status" className="mb-4 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">{message}<button className="ml-2 font-semibold underline" onClick={() => router.replace("/auth/login")}>Sign in</button></div> : null}
    {error ? <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
    <SignUpAuthScreen onSignUp={onSignUp} />
  </div>
}
