import test from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { resolve, join } from "node:path"

const root = resolve(import.meta.dirname, "..")
const read = (path) => readFileSync(resolve(root, path), "utf8")

function filesUnder(directory) {
  return readdirSync(resolve(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return filesUnder(path)
    return entry.isFile() && /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

test("global title template does not append a duplicate brand suffix", () => {
  const rootLayout = read("app/layout.tsx")
  assert.ok(rootLayout.includes('default: "Bower | The property management platform"'))
  assert.ok(rootLayout.includes('template: "%s"'))
  assert.equal(rootLayout.includes('template: "%s | Bower"'), false)
})

test("every authenticated dashboard route uses the Bower browser title", () => {
  const files = filesUnder("app/dashboard")
  const pagesWithMetadata = files.filter((path) => {
    const source = read(path)
    return /export\s+(?:const|async\s+function)\s+metadata|generateMetadata/.test(source)
  })

  assert.match(read("app/dashboard/layout.tsx"), /title:\s*\{\s*absolute:\s*["']Bower["']\s*\}/)
  for (const path of pagesWithMetadata) {
    assert.match(read(path), /title:\s*\{\s*absolute:\s*["']Bower["']\s*\}/, path)
  }
})

test("authentication routes keep their own browser titles", () => {
  assert.match(read("app/(marketing)/auth/login/page.tsx"), /title:\s*\{\s*absolute:\s*["']Sign in \| Bower Dashboard["']\s*\}/)
  assert.match(read("app/(marketing)/auth/sign-up/page.tsx"), /title:\s*\{\s*absolute:\s*["']Create account \| Bower Dashboard["']\s*\}/)
})

test("dashboard page headers do not repeat the active page name or introduction", () => {
  const header = read("components/dashboard/page-header.tsx")
  assert.match(header, /if\s*\(!actions\)\s*return\s+null/)
  assert.match(header, /\{actions\}/)
  assert.equal(header.includes("<h1"), false)
  assert.equal(header.includes("eyebrow ?"), false)
  assert.equal(header.includes("description ?"), false)

  const companyBand = read("components/company/company-band.tsx")
  assert.equal(companyBand.includes(">Workspace<"), false)
  assert.equal(companyBand.includes("description ?"), false)
  assert.match(companyBand, /\{companyName\}/)
})

test("dashboard pages do not render long instructional explainer panels", () => {
  const sources = filesUnder("app/dashboard").map(read)
  const joined = sources.join("\n")
  for (const phrase of [
    "How pins are placed",
    "How it works",
    "How matching works",
    "How quotations work",
    "Coordinates come from OpenStreetMap",
    "Use Update locations to fill in coordinates automatically",
  ]) {
    assert.equal(joined.includes(phrase), false, phrase)
  }
})
