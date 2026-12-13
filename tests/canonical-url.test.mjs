import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const canonicalOrigin = "https://v0-bower-startup.vercel.app"
const files = [
  ["app/layout.tsx", new URL("../app/layout.tsx", import.meta.url)],
  ["lib/brand.ts", new URL("../lib/brand.ts", import.meta.url)],
  ["app/robots.ts", new URL("../app/robots.ts", import.meta.url)],
  ["app/sitemap.ts", new URL("../app/sitemap.ts", import.meta.url)],
  ["app/rss.xml/route.ts", new URL("../app/rss.xml/route.ts", import.meta.url)],
]

test("all public metadata uses the canonical Bower origin", () => {
  for (const [name, path] of files) {
    const source = readFileSync(path, "utf8")
    assert.ok(source.includes(canonicalOrigin), `${name} must reference the canonical origin`)
    assert.ok(!source.includes("bower.africa"), `${name} must not advertise a retired public hostname`)
  }
})

test("package metadata points to the canonical Bower project", () => {
  const packageJson = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  )
  assert.equal(packageJson.homepage, `${canonicalOrigin}/`)
  assert.equal(
    packageJson.repository.url,
    "https://github.com/tdeztroy77-exd/Bower-startup.git",
  )
  assert.equal(
    packageJson.bugs.url,
    "https://github.com/tdeztroy77-exd/Bower-startup/issues",
  )
})
