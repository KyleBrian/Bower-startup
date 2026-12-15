import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8")

test("authentication routes render FirebaseUI rather than Bower credential forms", () => {
  assert.ok(read("../app/(marketing)/auth/login/page.tsx").includes("FirebaseSignIn"))
  assert.ok(read("../app/(marketing)/auth/sign-up/page.tsx").includes("FirebaseSignUp"))
  assert.ok(read("../components/auth/firebase-sign-in.tsx").includes("SignInAuthScreen"))
  assert.ok(read("../components/auth/firebase-sign-up.tsx").includes("SignUpAuthScreen"))
  const invite = read("../components/company/accept-invite-form.tsx")
  assert.ok(invite.includes("SignInAuthScreen"))
  assert.ok(invite.includes("SignUpAuthScreen"))
  assert.doesNotMatch(invite, /type="password"|signInWithEmailAndPassword|createUserWithEmailAndPassword/)
  assert.ok(read("../components/auth/firebase-ui-provider.tsx").includes("FirebaseUIProvider"))
})

test("old custom credential forms and Supabase Auth fallback are removed", () => {
  assert.equal(existsSync(new URL("../components/login-form.tsx", import.meta.url)), false)
  assert.equal(existsSync(new URL("../components/sign-up-form.tsx", import.meta.url)), false)
  assert.equal(existsSync(new URL("../components/auth-shell.tsx", import.meta.url)), false)
  const server = read("../lib/supabase/server.ts")
  const browser = read("../lib/supabase/client.ts")
  const session = read("../app/api/auth/session/route.ts")
  assert.ok(!server.includes("@supabase/ssr"))
  assert.doesNotMatch(server, /createServerClient/)
  assert.doesNotMatch(browser, /createLegacyClient|createBrowserClient/)
  assert.doesNotMatch(session, /legacyAccessToken|signInWithPassword/)
})

test("Firebase session endpoint accepts only Firebase ID token payloads", () => {
  const session = read("../app/api/auth/session/route.ts")
  assert.ok(session.includes("verifyFirebaseIdToken(idToken, true)"))
  assert.ok(session.includes("decoded.email_verified"))
  assert.doesNotMatch(session, /legacyAccessToken/)
})

test("auth presentation uses the requested Bower white split layout and page titles", () => {
  const login = read("../app/(marketing)/auth/login/page.tsx")
  const quote = read("../components/auth/auth-quote-panel.tsx")
  const brand = read("../components/brand-mark.tsx")
  const root = read("../app/layout.tsx")
  const styles = read("../app/globals.css")
  assert.ok(login.includes("Sign in | Bower Dashboard"))
  assert.ok(login.includes("Welcome back"))
  assert.ok(login.includes("Sign in to your account"))
  assert.ok(login.includes("text-[var(--m-ink)]"))
  assert.ok(login.includes("auth-page"))
  assert.ok(login.includes("max-w-2xl"), "sign-in content should use the expanded form measure")
  const signUp = read("../app/(marketing)/auth/sign-up/page.tsx")
  assert.ok(signUp.includes("max-w-2xl"), "sign-up content should use the same expanded form measure")
  assert.ok(signUp.includes('text-[var(--m-ink)]'), "sign-up heading and supporting text should use the Bower ink token")
  assert.ok(signUp.includes("FirebaseSignUp"), "sign-up must retain Firebase authentication")
  assert.ok(quote.includes("auth-quote-panel"))
  assert.ok(quote.includes("bg-white"))
  assert.ok(!brand.includes("text-clay"))
  assert.ok(brand.includes("Bower"), "wordmark should display Bower")
  assert.ok(root.includes("Bower | The property management platform"))
  assert.ok(styles.includes("auth-quote-panel::before"))
  assert.ok(styles.includes("-webkit-text-fill-color: #151b17"))
  assert.ok(styles.includes("width: 100% !important"))
  assert.ok(styles.includes("auth-firebase form"))
})
