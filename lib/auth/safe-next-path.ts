/**
 * Only allow same-origin, path-only redirects after sign-in.
 * Anything else falls back to the dashboard.
 */
export function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard"
  if (/[\u0000-\u001f\u007f]/.test(value) || /^\/[a-z][a-z0-9+.-]*:/i.test(value)) return "/dashboard"
  return value
}
