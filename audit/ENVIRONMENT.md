# Bower environment and architecture facts

This document describes the current Bower application, not the historical
PropDesk/Neon audit environment.

## Canonical production setup

- **Application:** Next.js App Router deployed through Vercel.
- **Canonical app origin:** `https://v0-bower-startup.vercel.app/`.
- **Identity:** Firebase Authentication for sign-in, registration, verification,
  recovery and session identity.
- **Database:** Supabase Postgres only. Firebase identity is validated by
  Supabase's third-party auth integration; application data is stored in
  Supabase and protected by Postgres RLS.
- **Storage:** Supabase Storage, with private buckets and scoped access policies.
- **Repository:** `tdeztroy77-exd/Bower-startup`.

## Required server and public configuration

- `NEXT_PUBLIC_APP_URL` must match the canonical production origin.
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` identify the
  Supabase project and public Data API key.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only and is used only for privileged
  maintenance operations.
- `NEXT_PUBLIC_FIREBASE_*` contains the Firebase web app configuration.
- `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_JSON` are server-only
  Firebase Admin configuration.
- `MIGRATION_SECRET` is required for production migration maintenance routes.

There is no supported `DATABASE_URL`, `POSTGRES_URL`, Neon client, or
fallback database. Do not add a second data provider or bypass Supabase RLS.

## Production change discipline

- Inspect the deployed Vercel project's Supabase URL before querying or
  changing a database; project display names are not authoritative.
- Inspect live columns, constraints, policies and existing data before writing
  migrations.
- Keep additive migrations in `supabase-setup/`, verify them against the live
  Supabase project and keep contract tests with the implementation.
- Run the GitHub CI workflow and verify the exact Vercel Preview commit before
  promoting a change to Production.
- A successful build does not replace end-to-end checks for authentication,
  RLS, Storage, company workspace access and financial workflows.

