import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8")

test("authentication routes render FirebaseUI rather than Bower credential forms", () => {
  assert.match(read("../app/(marketing)/auth/login/page.tsx"), /FirebaseSignIn/)
  assert.match(read("../app/(marketing)/auth/sign-up/page.tsx"), /FirebaseSignUp/)
  assert.match(read("../components/auth/firebase-sign-in.tsx"), /SignInAuthScreen/)
  assert.match(read("../components/auth/firebase-sign-up.tsx"), /SignUpAuthScreen/)
  assert.match(read("../components/company/accept-invite-form.tsx"), /SignInAuthScreen/)
  assert.match(read("../components/company/accept-invite-form.tsx"), /SignUpAuthScreen/)
  assert.doesNotMatch(read("../components/company/accept-invite-form.tsx"), /type="password"|signInWithEmailAndPassword|createUserWithEmailAndPassword/)
  assert.match(read("../components/auth/firebase-ui-provider.tsx"), /FirebaseUIProvider/)
})

test("old custom credential forms and Supabase Auth fallback are removed", () => {
  assert.equal(existsSync(new URL("../components/login-form.tsx", import.meta.url)), false)
  assert.equal(existsSync(new URL("../components/sign-up-form.tsx", import.meta.url)), false)
  assert.equal(existsSync(new URL("../components/auth-shell.tsx", import.meta.url)), false)
  const server = read("../lib/supabase/server.ts")
  const browser = read("../lib/supabase/client.ts")
  const session = read("../app/api/auth/session/route.ts")
  assert.doesNotMatch(server, /@supabase\\/ssr|createServerClient/)
  assert.doesNotMatch(browser, /createLegacyClient|createBrowserClient/)
  assert.doesNotMatch(session, /legacyAccessToken|signInWithPassword/)
})

test("Firebase session endpoint accepts only Firebase ID token payloads", () => {
  const session = read("../app/api/auth/session/route.ts")
  assert.match(session, /verifyFirebaseIdToken\\(idToken, true\\)/)
  assert.match(session, /decoded\\.email_verified/)
  assert.doesNotMatch(session, /legacyAccessToken/)
})

test("auth presentation uses the requested Bower white split layout and page titles", () => {
  const login = read("../app/(marketing)/auth/login/page.tsx")
  const quote = read("../components/auth/auth-quote-panel.tsx")
  const brand = read("../components/brand-mark.tsx")
  const root = read("../app/layout.tsx")
  const styles = read("../app/globals.css")
  assert.match(login, /Sign in \\| Bower Dashboard/)
  assert.match(login, /auth-page/)
  assert.match(quote, /auth-quote-panel/)
  assert.match(quote, /bg-white/)
  assert.doesNotMatch(brand, /text-clay.*[.]|bower<span/)
  assert.ok(brand.includes("Bower"), "wordmark should display Bower")
  assert.match(root, /Bower \\| The property management platform/)
  assert.match(styles, /auth-quote-panel::before/)
  assert.match(styles, /-webkit-text-fill-color: #151b17/)
})
