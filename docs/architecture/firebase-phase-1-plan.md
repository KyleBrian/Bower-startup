> **Status note — 2026-12-12:** This is the original Phase 1 execution record, not the current implementation guide. Firebase Authentication is now the active identity provider, Supabase Postgres is the only application database, and the deployed configuration must be verified from Vercel and the connected Supabase project. See `docs/architecture/bower-system-architecture.md` and `db/README.md` for current guidance.

# Firebase Phase 1 — foundation plan and execution record

> **Implementation status (2026-12-06):** The SDK/dependency blocker recorded below was resolved on `feat/firebase-auth-runtime` (PR #16). Firebase Web/Admin dependencies, lockfile, client/Admin initialization, and the auth contract are implemented and merged through PR #16 (`041448face1f7501a1d2fc092ca600b0abcb1f0c`). Supabase migrations 29, 30, 30c, 31 and 32 are applied. Firebase Web App configuration and the server-only Admin credential remain required before production authentication can be activated. Treat the old blocker text as historical; source code and CI are the current implementation record.

**Implementation branch:** `feat/firebase-auth-runtime` (PR #16; merged to `main`)  
**Foundation checkpoint:** PR #14 merged to `main`  
**Provider:** Firebase Authentication  
**Data platform:** Supabase  
**Firebase project:** `bower-87b84`  
**Supabase project ref:** `kgxyhvzimgybgpuvbcry`

## Objective

Prepare a real, secure Firebase foundation for Bower without switching any existing authentication path prematurely. Phase 1 ends with working SDK initialization, server-only Admin initialization, explicit environment validation, identity contracts and automated tests. Phase 2 implements request/session verification and replaces middleware behavior.

## Fixed architecture decisions

1. Firebase owns interactive identity: sign-up, sign-in, sign-out, verification, password recovery and password changes.
2. Supabase remains the data platform: PostgreSQL, Data API, Storage, Realtime and RLS.
3. Every Firebase token sent to Supabase must contain role: authenticated. This is a database API role, not a Bower workspace role.
4. Firebase UID is a string. Bower's canonical identity remains the existing UUID referenced by application foreign keys.
5. Existing users are linked only after proving control of both identities. Matching email addresses alone are insufficient.
6. Firebase Admin credentials are server-only. No service-account JSON, private key or Admin credential may be committed or exposed through NEXT_PUBLIC variables.
7. Existing Supabase Auth clients and pages remain operational until the replacement is complete and validated.
8. No live database migration, production setting change, paid infrastructure or deployment is part of Phase 1.

## Work breakdown

### 1. Dependency and package-manager preparation

- Add compatible firebase client SDK and firebase-admin server SDK dependencies.
- Keep versions explicit and compatible with Node 22 and the repository's Next.js runtime.
- Regenerate pnpm-lock.yaml using pinned pnpm@10.34.6.
- Run frozen-lockfile installation to prove manifest and lockfile agree.
- Do not hand-edit the lockfile or commit a package manifest that breaks CI.

### 2. Browser Firebase initialization

Create a client-only singleton adapter that:
- validates public Firebase config;
- verifies configured project ID is exactly bower-87b84;
- reuses an existing Firebase app instance rather than initializing duplicates;
- exports Firebase Auth;
- does not initialize Firebase Admin or expose privileged credentials;
- does not change Supabase data-client wiring in this phase.

### 3. Server-only Firebase Admin initialization

Create a server-only adapter that:
- imports Firebase Admin only from server modules;
- initializes/reuses the Admin app safely across Next.js hot reloads and warm server instances;
- pins expected project ID to bower-87b84;
- supports the hosting environment's approved Application Default Credentials or explicit server-only service-account environment configuration;
- validates required credentials without logging secret values;
- never constructs a privileged client in a browser-importable module.

Do not invent or commit service-account secrets. The credential format must match the Vercel runtime configuration selected for Bower.

### 4. Identity and token contracts

Retain and refine lib/auth/firebase-contract.ts as the dependency-light shared boundary:
- fixed Firebase issuer and audience;
- required role: authenticated claim;
- Firebase UID and verified email fields;
- token issue/expiry metadata;
- explicit distinction between untrusted decoded claims and server-verified identity;
- typed public configuration and server configuration status.

A TypeScript interface alone is not proof of identity. Only Firebase Admin verification can produce a trusted server identity.

### 5. Environment contract

Keep public web config separate from Admin configuration:
- public: NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_APP_ID, optional sender/storage fields;
- server: FIREBASE_PROJECT_ID and selected server credential mechanism;
- Supabase public URL/key remain available for data clients;
- SUPABASE_SERVICE_ROLE_KEY remains server-only and is not a substitute for Firebase Admin credentials.

Missing Firebase config must fail closed for Firebase-authenticated operations. Do not silently fall back to Supabase password authentication after migration.

### 6. Tests and validation

Add tests for:
- complete and incomplete public Firebase configuration;
- wrong Firebase project ID;
- missing Admin configuration;
- safe repeated initialization behavior where testable;
- required role/issuer/audience contract;
- absence of secrets from public config.

Run:
- frozen-lockfile dependency install;
- pnpm check:client;
- pnpm exec tsc --noEmit;
- focused Firebase contract/config tests;
- pnpm build.

Record actual command output. A successful Next build is not a substitute for TypeScript or auth behavior tests.

## Phase 1 exit criteria

The Phase 1 code exit criteria are implemented and merged to `main` through PR #16 (`041448face1f7501a1d2fc092ca600b0abcb1f0c`). Phase 1 is code-complete but not production-activated; Firebase project credentials and end-to-end validation remain outstanding. Its code exit criteria are:
- Firebase SDK packages are in the manifest and pnpm lockfile;
- browser and server initialization modules are implemented and correctly separated;
- project/claim/config contracts are enforced;
- focused tests and repository checks pass;
- no existing auth flow has been switched or removed;
- production authentication has not been activated; subsequent, separately authorized Supabase identity/RLS migrations were applied as recorded in Phase 2.
- architecture and environment documentation match implementation.

## Execution record — 2026-12-05

### Completed during this execution

- Re-opened and integrity-checked the uploaded repository ZIP (1,015 archive entries; 667 project files).
- Cross-checked the foundation branch and key auth/data files against GitHub main.
- Created docs/architecture/bower-system-architecture.md.
- Added fixed Firebase issuer and audience constants plus a post-verification claim-envelope guard in lib/auth/firebase-contract.ts. The guard requires the expected issuer, audience, non-empty UID, valid time claims and role: authenticated; its documentation explicitly states it does not verify JWT signatures and must only run after Firebase Admin verification.
- Added tests/firebase-contract.test.mjs and the test:firebase-contract package script.
- Ran the focused contract tests under Node v22.16.0: 7 tests passed, 0 failed.
- Confirmed package-manager contract is pnpm@10.34.6, Node 22 in CI and frozen-lockfile installation.
- Confirmed current auth boundary: browser Supabase SSR client, server Supabase SSR client, Supabase-driven middleware, Supabase Auth server actions, and a separate Firebase-token Supabase browser client not yet used by the application.
- Confirmed middleware also enforces dashboard redirects, API 401 responses, email verification and subscription status; these are Phase 2 migration requirements.
- Confirmed company authorization consumes canonical Bower UUIDs and service-role access is a separate privileged server boundary.
- Confirmed the database and identity concerns are separate: Firebase supplies identity and Supabase Postgres remains the single application data store.

### Historical blocker — resolved on PR #16

The isolated runtime used during the initial Phase 1 checkpoint could not reach the npm registry, so the SDK install was deferred at that time. The dependency gate was subsequently completed on a network-enabled GitHub Actions runner: Firebase Web SDK 13.4.0 and Firebase Admin 14.5.1 are pinned in `package.json`, and `pnpm-lock.yaml` was regenerated. Browser/Admin initialization and the runtime auth code were merged to `main` through PR #16.

The original network limitation was tooling-related, not a Firebase/Supabase compatibility issue.

### Current activation gates

- Supabase migrations `firebase_identity_bridge_29`, `firebase_identity_function_compat_30`, `firebase_company_member_policy_helper_30c`, `firebase_rls_policy_compat_31` and `firebase_auth_provisioning_32` have been applied to the live project; catalog and revocation checks passed.
- Vercel has `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and `FIREBASE_PROJECT_ID` configured for production, preview and development.
- The Firebase Web App values (`NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_APP_ID`) and server-only `FIREBASE_SERVICE_ACCOUNT_JSON` are still missing.
- Enable Firebase Email/Password, add the production host to Firebase Authorized domains, and run end-to-end Firebase/Supabase RLS, Storage, invitation and revocation tests before production rollout.

## Continuation note — Phase 2 implementation

After the Phase 1 foundation checkpoint was merged, Phase 2 proceeded on a separate branch at the user's direction. The Firebase session runtime, middleware migration, browser/server adapters and auth consumer migration are implemented in PR #16, merged to `main`. The remaining work is Firebase configuration and end-to-end activation validation, not SDK installation.
