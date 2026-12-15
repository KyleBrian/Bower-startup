import type { Metadata } from "next"
import { Suspense } from "react"
import { FirebaseSignIn } from "@/components/auth/firebase-sign-in"
import { AuthQuotePanel } from "@/components/auth/auth-quote-panel"
import { BrandWordmark } from "@/components/brand-mark"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: { absolute: "Sign in | Bower Dashboard" }, description: "Sign in to your Bower workspace." }

const signInTestimonial = {
  quote: "The month used to end with two days of copying figures. Now the statement is already waiting when I sit down.",
  name: "Ray Elite",
  role: "Property agency",
}

export default function LoginPage() {
  return (
    <main className="auth-page grid min-h-screen bg-white lg:grid-cols-2">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="mx-auto w-full max-w-2xl">
          <BrandWordmark href="/" size="lg" />
          <h1 className="mt-10 text-3xl font-semibold tracking-tight text-[var(--m-ink)]">Welcome back</h1>
          <p className="mt-2 text-base leading-6 text-[var(--m-ink)]">Sign in to your account</p>
          <div className="mt-8">
            <Suspense fallback={<p className="text-sm text-[var(--m-ink)]">Loading sign-in…</p>}>
              <FirebaseSignIn />
            </Suspense>
          </div>
        </div>
      </section>
      <AuthQuotePanel testimonial={signInTestimonial} />
    </main>
  )
}
