# Bower database guide

**Supabase Postgres is Bower's only application database.** Firebase Authentication is
the identity provider; Supabase validates Firebase-issued tokens through its
third-party auth integration. Supabase Postgres owns application records and
row-level security. Supabase Storage owns private user and property files.

There is no second database provider, fallback connection string, or parallel
application schema. Do not add `DATABASE_URL`, `POSTGRES_URL`, a standalone
Postgres client, or a second migration runner.

## Production database

The Bower application is connected to the Supabase project whose URL is stored
in Vercel's `NEXT_PUBLIC_SUPABASE_URL`. The project display name is not an
identity check: verify the URL/project reference against the deployed Vercel
environment before changing a database.

Server-only operations use `SUPABASE_SERVICE_ROLE_KEY`. It must never be
exposed through a `NEXT_PUBLIC_*` variable or returned from an API response.
Normal user requests use the Firebase-backed Supabase session and must remain
subject to the table's RLS policies.

## Schema and migrations

- The canonical SQL source files live in `supabase-setup/`.
- Applied production migrations are tracked by Supabase migration history.
- Keep every production schema change in a new, numbered SQL file. Never
  rewrite a migration that has already been applied.
- Before applying a migration, inspect the live schema and existing data.
  Preserve legacy records; do not invent missing owners, users, payments or
  relationships to satisfy a new constraint.
- Apply the migration through the connected Supabase migration workflow, then
  verify the resulting columns, constraints, indexes, triggers and RLS policies
  with SQL queries.
- Update `db/SCHEMA.md`, the relevant contract tests and the owning API/UI
  implementation in the same change.
- The legacy `PATCH_LOG` in `lib/system.ts` describes the original in-app
  patch registry only. It is not a substitute for Supabase migration history
  and must not be assumed to include every later `supabase-setup/` migration.

The protected API routes under `app/api/migrations/` are Supabase-only. They
require `MIGRATION_SECRET` in production and a server-side service-role
connection; they do not connect to an external database.

## Security requirements

- Enable RLS on every exposed application table.
- Policies must authorize the actual user, workspace, property, unit and
  service scope; `TO authenticated` alone is not authorization.
- Never use user-editable Firebase/Supabase user metadata as an authorization
  claim. Use verified server-side identity and database relationships.
- Never expose the service-role key to browser or mobile code.
- Treat ownership shares as legal data: all recorded legal owners must total
  exactly 100%, and a verified property cannot lose its complete owner set.
- Preserve audit/history records when agreements, assignments or relationships
  are ended. Prefer explicit status/effective dates over destructive deletion.

## Backup and retention

User-initiated backups are stored in the existing Supabase backup records and
private Supabase Storage when the payload exceeds the inline size limit.
Backups must remain user-scoped, schema-validated and protected by RLS.
