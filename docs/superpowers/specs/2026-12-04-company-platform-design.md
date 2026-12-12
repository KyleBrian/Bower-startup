> **Historical design record:** This document captures the original company-platform design discussion. For current schema, deployment and permission behavior, use `docs/architecture/bower-system-architecture.md`, `db/README.md` and the live Supabase migration history.

# The Company platform, and the end of the arcade of boxes

- Date: 2026-12-04
- Repo: `Bower-startup` (Next 16 App Router, React 19, Tailwind v4, Firebase Authentication + Supabase Postgres)
- Status: implemented except where marked *not built*

---

## 1. Why "Company" sent you to Settings

This was not an AI mistake and it was not a settings problem. It was a
**schema problem wearing a settings problem costume**, and the chain is
short:

1. `app/dashboard/company/page.tsx` resolves the workspace through
   `requireCompanyMember()`, which reads `companies` and `team_members`
   through the Supabase PostgREST client.
2. The company schema lives in two patches: `10-operations-module.sql`
   (partial) and `26-company-directory.sql` (the real thing — profile
   columns, `company_events`, `company_invitations`, `company_presence`,
   `notifications.company_id`, the `accept_company_invitation` RPC).
3. **Patch 26 has never been applied to any database.** It was blocked
   as B1 in `BLOCKED.md` and never shipped.
4. So `team_members` has no `department`, `job_title`, `avatar_url`,
   `phone`, `status` or `last_seen_at`; the company tables do not exist;
   the RPC does not exist.
5. The PostgREST select fails → `CompanyAuthError(500)` → the page
   catches it and renders **"Your workspace is not ready"** with a button
   labelled **"Open company settings"**.
6. Settings writes `user_profiles.company_name` and a `companies` row.
   It cannot create the missing tables. You land back where you
   started.

The error message was the bug. The repository already had the right
primitive — `isMissingTableError()` at `lib/api/index.ts:119`, which
recognises `42P01` and `PGRST205` — and the company code never called
it. So "the schema is not installed" was reported to the user as "you
have no company yet", and the user was sent to Settings to fix
something Settings could not touch.

### The fix, in three parts

| Problem | Fix |
| --- | --- |
| Missing schema reported as "no company" | `lib/company/schema.ts` — `detectCompanySchema()` probes every table AND every column, and classifies `42P01`/`PGRST205` (table) and `42703`/`PGRST204` (column) separately from a permission error |
| The "go to Settings" dead end | `POST /api/company/workspace` creates the workspace in place, in one field, idempotently. `CreateWorkspaceCard` renders it on the Company page |
| A pending invitation looking like "no company" | The Company page checks `company_invitations` first and offers to accept rather than offering to create a second workspace |

---

## 2. The architecture

### 2.1 One database path

Bower uses Supabase Postgres as its only application database. The Supabase
schema, PostgREST API and row-level security policies are the single source
of truth for properties, owners, tenants, company workspaces, payments and
operational records. The company platform uses this same data and permission
model; it does not maintain a separate schema or database connection.

All new schema changes belong in the numbered `supabase-setup/` migration
sequence. Applied migrations are tracked by Supabase. The live database must
be inspected before each change, and code that depends on a new function or
column must not be released before that migration is verified.

### 2.2 The data model

`supabase-setup/27-company-platform.sql` (patch `p_2026_12_001`):

```
companies            (existing) owner, slug, type
team_members        + capacity_units, manager_member_id,
                      employment_type, started_at
landlord_assignments  company_id, landlord_id, member_id,
                      role(lead|support), note
                      UNIQUE(landlord_id) WHERE role = lead
managed_landlords   + lead_member_id, contact_role
properties          + company_id, assigned_member_id
tenants             + company_id, assigned_member_id
maintenance_requests + company_id, assigned_member_id,
                      responsibility(company|tenant|landlord)
company_tasks         title, status, priority, assignee_member_id,
                      landlord_id, property_id, due_at
notifications       + actor_user_id, actor_name, entity_type,
                      entity_id, audience(direct|company)
```

Three decisions worth defending:

**Allocation is its own table, not a column.** `managed_landlords.manager`
was a free-text field nobody maintained. A landlord can have one lead
and several people helping, so a single column cannot hold the truth.
The partial unique index makes "one lead" a database guarantee rather
than an application convention — a race between two admins cannot
produce two leads.

**`responsibility` is separate from `assigned_member_id`.** "Who is
doing this repair" and "who is paying for it" are different questions.
A tenant pays for a leaking tap; the landlord pays for a failed
boiler; the agency absorbs the rest. The question the field answers is
literally *"who is responsible for this payment, not just who is
getting paid."*

**Company scope is added to the operational tables.** Everything in
Bower is scoped by `user_id`, which means the agency owner holds the
portfolio and every other team member holds nothing — the single-user
assumption the company section exists to break. `company_id` plus a
member-scoped SELECT policy gives a member read access to the
portfolio they are answerable for. Writes stay with the owner and the
admins: reading the portfolio and changing it are different
permissions.

### 2.3 Permissions

`lib/company/permissions.ts` is one matrix, read by the routes, the UI
and the tests. Six actions were added:

| Action | admin | manager | agent | accountant | viewer |
| --- | --- | --- | --- | --- | --- |
| `view_allocation` | ● | ● | ● | — | — |
| `assign_landlord` | ● | ● | — | — | — |
| `assign_property` | ● | ● | — | — | — |
| `assign_maintenance` | ● | ● | ● | — | — |
| `manage_capacity` | ● | — | — | — | — |
| `create_task` | ● | ● | ● | — | — |

On the Supabase path RLS is the backstop; in the application the matrix
is the primary control. Both are asserted: 8 new tests in
`tests/company/authz.test.ts` territory, 33 new tests in total across
`tests/company/allocation.test.ts`, `tests/company/schema.test.ts` and
`tests/notifications.test.ts`.

### 2.4 The algorithms

`lib/company/allocation.ts` — pure functions, no I/O, so the screen and
the server cannot disagree.

- **`capacityOf(member)`** — the member's own `capacity_units`, else the
  default of 40. Zero and nonsense are treated as *unset*, not as *no
  capacity*.
- **`unitsCarried(member)`** — the units of the landlords where the
  member is the **lead**. A support assignment is presence, not
  capacity: otherwise somebody helping on six portfolios would read as
  carrying six.
- **`loadRatio`** — `units / capacity`. Capacity is a **ceiling**, not a
  target. 90% is healthy; 130% is why the rebalance button exists.
- **`suggestAssignee(landlord)`** — the eligible person with the most
  room **relative to their ceiling**, not the fewest units. An agent
  with a ceiling of 60 and 30 units is emptier than a clerk with a
  ceiling of 20 and 15 units. Ties break on absolute units and then on
  name, so the same company always gets the same answer — a suggestion
  that changes on reload is not a suggestion anybody trusts. A
  portfolio too big for anybody is still assigned, and flagged.
- **`rebalancePlan()`** — for each over-capacity person, offers their
  **smallest** portfolio first (the cheapest change that fixes the
  problem), and keeps going until they are back under their ceiling.
  Whole portfolios move: splitting one landlord between two people is
  representable but nobody wants to explain that to a landlord.

### 2.5 The surfaces

The Company section is a workspace with three surfaces, not one page
with everything on it:

```
┌──────────────────────────────────────────────────────────┐
│ BAND — company name, who is online now, the bell         │
├──────────────────────────────────────────────────────────┤
│ People │ Allocation │ Calendar          ← the rail       │
├──────────────────────────────────────────────────────────┤
│ THE STRIP — one ruled band of six numbers                │
├──────────────────────────────────────────────────────────┤
│ the surface                                              │
└──────────────────────────────────────────────────────────┘
```

- **People** — the directory (already rows, not cards), with the
  team's workload on it, so a person is not just a name but a
  capacity.
- **Allocation** — four surfaces in the order a manager asks the
  questions: *what has nobody holding it* (with the suggestion and
  how much room that person has left), *what a person holds*, *what
  is on the pile* (open tasks), and *is the load fair*. The suggestion
  under an unowned landlord is the algorithm made visible.
- **Calendar** — unchanged, now inside the workspace shell.

### 2.6 API

| Route | Does |
| --- | --- |
| `POST /api/company/workspace` | Creates the workspace and the owner membership. Idempotent. Returns `409 code: schema_missing` with the patch id when the schema is absent |
| `GET /api/company/allocation` | Landlords, assignments, members with their loads, tasks, suggestions, rebalance plan, totals |
| `POST /api/company/allocation` | Assign / unassign a landlord, or set a member's capacity. Each action checks its own permission |

Scoping on the allocation board: an admin or manager sees the whole
company; **an agent sees only the landlords they are answerable for**.
The landlords table is the agency's business, not the whole team's to
browse.

---

## 3. The visual system

### 3.1 The arcade of boxes

Every dashboard page opened with a grid of 3–4 `StatCard`s. Each card
was its own rounded panel with its own border, its own shadow and a
**coloured icon tile** — and the pages passed four different accent
colours, so a row of four metrics showed four different hues next to
one another, matching nothing. That is the "weird colour matching",
and the boxes are the arcade.

`StatCard` is now a **cell**: no border of its own, no shadow, no
coloured tile. The icon is a small monochrome glyph beside the label.
The wrapper on 13 pages became one ruled strip with hairline dividers
(`gap-px` over a border-coloured background), and on a phone the strip
is two columns wide instead of one box per metric stacked down the
screen.

This is the same pattern the dashboard overview already used
(`PulseStrip`), so the workspace speaks one language.

### 3.2 Notifications

The old feed was, per event: a coloured dot, a heading, a paragraph and
a type chip. Four boxes per event, and the shape of a design system
rather than the shape of an activity.

Every serious product converged on the same answer, and the research
(60fps.design, Linear, GitHub, Slack, Stripe, Notion) says it plainly:
an event line answers **who did what to what**, in that order, and the
eye learns where to look. So `lib/notifications.ts` splits every
notification into actor / action / object, and one shared
`ActivityFeed` renders both bells:

- a face when there was a person, a glyph when the system did it
- the actor in semibold, the action in regular, the object in muted
- day dividers that stick
- three filters: **All / Needs you / Unread**
- unread = a dot and weight, never colour alone
- a 2px severity rail on the leading edge, **only on unread rows** — a
  rail on every row makes every row look urgent

The storage side follows: `notifications` gained `actor_user_id`,
`actor_name`, `entity_type`, `entity_id` and `audience`, and company-
wide notices are readable by the company while direct notices stay
readable only by their recipient.

### 3.3 Motion

`app/globals.css` now carries the **Material 3 Expressive** spring
vocabulary — published, named, two kinds of movement and three speeds
each, rather than hand-tuned easings scattered through the codebase:

```
expressive fast spatial    0.42, 1.67, 0.21, 0.90   350ms
expressive default spatial 0.38, 1.21, 0.22, 1.00   500ms
expressive slow spatial    0.39, 1.29, 0.35, 0.98   650ms
expressive fast effects    0.31, 0.94, 0.34, 1.00   150ms
expressive default effects 0.34, 0.80, 0.34, 1.00   200ms
expressive slow effects    0.34, 0.88, 0.34, 1.00   300ms
```

Bower uses **expressive** for anything a person touches — a row that
arrives, a bar that grows, a sheet that opens — and **standard** for
anything that happens on its own. `prefers-reduced-motion` is still
honoured globally.

### 3.4 The landing page gap

`DashboardPreview` had a hole in its bottom-left corner: the queue
column ended ~60px above the bottom of the right rail, so the Overview
looked half-finished. The miniature now carries the same weight on
both sides — the queue **and** a "Recent activity" panel on the left,
the portfolio ring and the service bars on the right — which is also
what the real dashboard does.

---

## 4. What is not built

Honest list. The order below is the order the work should continue in.

1. **Chat** — channels, DMs, threads, mentions, realtime. No tables
   exist. This is the Slack half of "Notion and Slack for teams" and it
   is the largest remaining piece.
2. **Tasks UI** — `company_tasks` has a schema and the allocation board
   reads it, but there is no surface to create, triage or close a task.
   This is the ClickUp half.
3. **Meetings** — `company_events` has no attendees, RSVP, agenda or
   room link. A meeting is an event with a participant list and a
   decision at the end.
4. **Assigning a person to a property or a maintenance job** — the
   columns (`properties.assigned_member_id`,
   `maintenance_requests.assigned_member_id`, `responsibility`) are in
   the schema and the permissions exist, but the screens that set them
   are not built.
5. **Cross-company agency onboarding and acceptance.** A company must not gain access to another company's portfolio until an invitation and scoped acceptance flow exists.

---

## 5. Deployment

Two patches, in this order. The patch runner is an endpoint on the app
itself, so no database console is needed:

```bash
# 1. the company workspace (was never applied)
curl -X POST "$NEXT_PUBLIC_APP_URL/api/migrations/run" \
  -H "x-migration-secret: $MIGRATION_SECRET" \
  -H "content-type: application/json" \
  -d '{"patch_ids":["26-company-directory.sql"]}'

# 2. the platform: allocation, company scope, tasks, notification actors
curl -X POST "$NEXT_PUBLIC_APP_URL/api/migrations/run" \
  -H "x-migration-secret: $MIGRATION_SECRET" \
  -H "content-type: application/json" \
  -d '{"patch_ids":["27-company-platform.sql"]}'
```

Both files are idempotent, so running them twice is safe. Until they
are applied, the Company page says so and names the patch — it does
not send anybody to Settings.
