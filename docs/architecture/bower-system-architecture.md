# Bower system architecture

**Status:** Current architecture reference  
**Reviewed:** 2026-12-12  
**Repository:** `tdeztroy77-exd/Bower-startup`  
**Canonical application:** `https://v0-bower-startup.vercel.app/`

## 1. Runtime

Bower is a Next.js App Router property-management platform deployed on Vercel.

- Next.js 16, React 19 and TypeScript.
- Web application with Capacitor iOS/Android and Electron desktop shells.
- Firebase Authentication handles registration, verification, sign-in, recovery and session identity.
- Supabase Postgres is the only application database.
- Supabase Storage holds private application files.
- Supabase Realtime delivers authorized workspace updates.
- Row-level security and domain authorization govern access to properties, units, owners, tenants, payments and company workspaces.

There is one database schema and one migration source. Do not add a second Postgres provider, SQL driver, fallback database URL or parallel migration runner.

## 2. Request and identity flow

1. The browser or native shell opens the hosted Bower application.
2. Firebase Authentication establishes the user's identity.
3. The server verifies Firebase ID tokens and establishes the application session.
4. Supabase validates Firebase-issued tokens through the configured third-party authentication integration.
5. User-scoped Supabase clients perform normal reads and writes under RLS.
6. Server-only service-role access is reserved for explicitly privileged callbacks and maintenance jobs.

The Firebase UID is not the Bower database user ID. The private identity-link table maps the verified Firebase UID to Bower's canonical UUID. Do not authorize from browser-supplied IDs or user-editable metadata.

The service-role key must never be sent to a browser, native client, log or API response.

## 3. Database and migrations

Supabase Postgres is the single source of truth for application data. The deployed Vercel project's `NEXT_PUBLIC_SUPABASE_URL` identifies the connected project; the Supabase dashboard display name is not authoritative.

- Canonical SQL setup and migration files live in `supabase-setup/`.
- Applied production migrations are recorded in Supabase migration history.
- Additive schema changes require a new numbered SQL file.
- Never rewrite an already-applied migration.
- Inspect live columns, constraints, indexes, triggers, grants, RLS policies and existing records before changing schema.
- Verify migrations against the connected Supabase project before deploying code that depends on them.
- Scheduled scans use Supabase RPCs. Schema changes are handled by the release process, not by cron requests.

See `db/README.md` for the operational database contract and `db/SCHEMA.md` for the schema inventory.

## 4. Workspace and property domain

Bower supports independent property owners and property-management companies as first-class customers.

- A user has a personal workspace and may belong to multiple company workspaces.
- A person or organisation is represented once in the shared Contacts directory.
- Property ownership is distinct from property management.
- A property may have multiple legal owners; recorded ownership shares must total exactly 100%.
- Properties contain separate unit records.
- Multiple management agreements may apply to a property, with explicit whole-property or unit scope, service scope, effective dates and fee terms.
- Company assignments and permissions are scoped to the relevant property, unit, service and workspace.
- Historical agreements and operational records must remain attributable after an arrangement ends.

Do not infer legal ownership from a management agreement, a company assignment or a tenant record.

## 5. Operational records

Property and unit context flows into the operational modules, including:

- tenants and leases;
- rent payments and M-Pesa reconciliation;
- maintenance, inspections and damages;
- expenses, documents and quotations;
- tasks, company channels and messages;
- reporting and portfolio analytics.

A financial write must preserve the payment reference, tenant, property, applicable unit and management arrangement where those records are available. Reconciliation decisions must retain an audit trail and enforce workspace ownership in the database.

## 6. External integrations

- M-Pesa/Daraja for payment callbacks, STK Push, paybill and reconciliation.
- Stripe for card billing and subscription lifecycle.
- OpenStreetMap Nominatim for address geocoding.
- Firebase for identity.
- Vercel for application hosting and scheduled deployment workflows.

External callbacks have route-specific authentication and validation rules. Do not make a public provider callback depend on a browser session. Use the server-only service role only where the callback must write on behalf of the identified workspace.

## 7. Browser metadata and navigation

- Authenticated dashboard routes use the browser title `Bower`.
- Authentication routes use their authentication-specific page titles.
- The public marketing site retains its marketing title and metadata.
- Dashboard feature pages should rely on their controls, labels and status indicators; avoid long instructional paragraphs that interrupt operational work.

## 8. CI and release discipline

The repository uses pnpm as its declared package manager and Node 22 in GitHub Actions.

A production change is not release-ready until:
1. the owning contract tests pass;
2. TypeScript and the production build pass;
3. the exact commit has a successful Vercel Preview;
4. affected data flows and permissions are verified in Preview;
5. the required Supabase migration is confirmed applied;
6. the exact verified commit is promoted to Production.

A successful build alone is not evidence that authentication, RLS, Storage, M-Pesa reconciliation, billing or company permissions work end to end.

## 9. Production safety rules

- Never create parallel identities or duplicate owner/contact records to work around a missing relationship.
- Never invent owner shares, management mandates, payments or tenant assignments.
- Keep ownership shares at exactly 100% for a complete legal-owner set.
- Preserve history through status and effective dates rather than destructive deletion.
- Fail closed when schema validation, authorization or a required database operation cannot be completed.
- Do not report a deployment as live until Vercel confirms the exact commit and target environment.
