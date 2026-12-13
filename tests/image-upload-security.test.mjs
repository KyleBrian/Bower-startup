import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import sharp from "sharp"
import { sanitizeUploadedImage } from "../lib/security/sanitize-uploaded-image.ts"

const root = resolve(import.meta.dirname, "..")
const read = (path) => readFileSync(resolve(root, path), "utf8")

test("untrusted images are decoded and re-encoded as clean WebP", () => {
  const sanitizer = read("lib/security/sanitize-uploaded-image.ts")
  assert.match(sanitizer, /import sharp from "sharp"/)
  assert.match(sanitizer, /limitInputPixels: MAX_IMAGE_PIXELS/)
  assert.match(sanitizer, /MAX_IMAGE_PIXELS = 40_000_000/)
  assert.match(sanitizer, /MAX_IMAGE_DIMENSION = 8_000/)
  assert.match(sanitizer, /\.rotate\(\)/)
  assert.match(sanitizer, /\.webp\(\{ quality: 82, effort: 4 \}\)/)
  assert.match(sanitizer, /toBuffer\(\{ resolveWithObject: true \}\)/)
})

test("avatar uploads store only sanitized WebP bytes", () => {
  const route = read("app/api/profile/avatar/route.ts")
  assert.match(route, /sanitizeUploadedImage/)
  assert.match(route, /safeImage\.inputMimeType !== declaredType/)
  assert.match(route, /profile\.webp/)
  assert.match(route, /safeImage\.buffer/)
  assert.match(route, /contentType: "image\/webp"/)
})

test("property photo uploads store sanitized WebP bytes", () => {
  const route = read("app/api/properties/[id]/photos/route.ts")
  assert.match(route, /sanitizeUploadedImage/)
  assert.match(route, /safeImage\.inputMimeType !== declaredType/)
  assert.match(route, /randomUUID\(\)\}\.webp/)
  assert.match(route, /safeImage\.buffer/)
  assert.match(route, /contentType: "image\/webp"/)
  assert.match(route, /captionValue\.length > 500/)
})

test("document image uploads are sanitized before storage", () => {
  const route = read("app/api/documents/upload/route.ts")
  assert.match(route, /sanitizeUploadedImage/)
  assert.match(route, /if \(declaredType\.startsWith\("image\/"\)\)/)
  assert.match(route, /storedBuffer = safeImage\.buffer/)
  assert.match(route, /storedType = "image\/webp"/)
  assert.match(route, /storedExtension = "webp"/)
})

test("sharp is pinned in the manifest and lockfile", () => {
  const pkg = JSON.parse(read("package.json"))
  const lock = read("pnpm-lock.yaml")
  assert.equal(pkg.dependencies.sharp, "0.35.6")
  assert.match(lock, /sharp:\n        specifier: 0\.35\.6\n        version: 0\.35\.6\(@types\/node@22\.20\.4\)/)
})

test("malformed image payloads are rejected", async () => {
  await assert.rejects(() => sanitizeUploadedImage(Buffer.from("<html>not an image</html>")))
})

test("trailing active payloads are not retained in the re-encoded WebP", async () => {
  const original = await sharp({
    create: { width: 2, height: 2, channels: 3, background: { r: 180, g: 90, b: 40 } },
  }).png().toBuffer()
  const hostilePayload = Buffer.concat([original, Buffer.from("<script>alert(1)</script>")])
  const safe = await sanitizeUploadedImage(hostilePayload)
  const metadata = await sharp(safe.buffer).metadata()

  assert.equal(safe.inputMimeType, "image/png")
  assert.equal(metadata.format, "webp")
  assert.equal(metadata.width, 2)
  assert.equal(metadata.height, 2)
  assert.equal(safe.buffer.includes(Buffer.from("<script>")), false)
})
