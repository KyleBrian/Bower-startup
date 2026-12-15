import type { Metadata } from "next"
import { FirebaseSignUp } from "@/components/auth/firebase-sign-up"
import { AuthQuotePanel } from "@/components/auth/auth-quote-panel"
import { BrandWordmark } from "@/components/brand-mark"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: { absolute: "Create account | Bower Dashboard" }, description: "Create your Bower account to manage your properties, tenants and payments." }

const signUpTestimonial = {
  quote:
    "When we started, I thought we were building a tool for landlords. What we are building is a calmer way to run a portfolio: every tenant, payment and repair in one place, from the first login. That is what Bower stands for, and it is what I try to bring to every conversation about it.",
  name: "Bridget Daniels Mumbi",
  role: "Content and Marketing Lead, Bower",
}

export default function SignUpPage() {
  return (
    <main className="auth-page grid min-h-screen bg-white lg:grid-cols-2">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="mx-auto w-full max-w-2xl">
          <BrandWordmark href="/" size="lg" />
          <h1 className="mt-10 text-3xl font-semibold tracking-tight text-[var(--m-ink)]">Create your account</h1>
          <p className="mt-2 text-base leading-6 text-[var(--m-ink)]">Create your Bower account to manage your properties, tenants and payments.</p>
          <div className="mt-8">
            <FirebaseSignUp />
          </div>
        </div>
      </section>
      <AuthQuotePanel testimonial={signUpTestimonial} />
    </main>
  )
}
