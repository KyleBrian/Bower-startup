# DECISIONS — Company workspace build

Every choice made while building the Company section that is not a
mechanical copy of the build brief. The brief is the contract; this
file records where the repository's reality forced a deviation, and why.

The build brief (`pasted-text.txt`, "MASTER BUILD BRIEF") was written
against an assumed snapshot of Bower. The repository in
`Bower-startup-main` differs in several load-bearing ways — Next 16
rather than 14, React 19, Tailwind v4, `lib/api/index.ts` rather than
`lib/api.ts`, an existing `notifications` table, and no Realtime usage
anywhere. Where the brief and the repository disagreed, the repository
won, and the difference is recorded below.

---

## D1 — Company notifications REUSE the existing `notifications` table

**Brief said:** create a new table `company_notifications` (Section 6),
and Section 20 says "Do not create a parallel notification system if one
already exists."

**Repository already has:** `public.notifications` (created by
`03-notifications.sql`) with `user_id`, `type`, `title`, `message`,
`severity`, `link`, `is_read`, `metadata`, `created_at` — plus
`/api/notifications`, a working `NotificationsBell`, RLS policies and a
`mark_all_notifications_read` RPC.

**Decision:** `26-company-directory.sql` adds `company_id` to the
existing table. No second table, no second bell in the header, no
second unread counter.

**Why:** the brief's own Section 20 forbids the parallel system. Two
notification stores would mean two feeds, two badges, two places to
forget RLS, and a notification that exists in one store but not the
other. The existing table's shape is a superset of what the company
feed needs — it even has `severity` and `link`, which the brief's
proposed table did not.

**Contract kept:** `GET /api/company/notifications` still returns
`{ notifications, unread }`. The brief's `company_notifications` column
names (`payload`, `read_at`) map onto the existing `metadata` and
`is_read`.

**Consequence:** company notifications appear in the existing global
bell as well as the company-scoped bell. That is deliberate — nothing
should be hidden because you are on a different page.

---

## D2 — The two owner-only RLS policies had to be widened

**Brief said:** the migration should add new tables and their policies.
Its SQL did not touch `companies` or `team_members` policies.

**Problem:** the brief's own FIX 2 requires `GET /api/company` to
return the company and the directory to any active member. But:

- `companies_select_own` matched only `auth.uid() = owner_id`, so a
  member could not even read their own company's row;
- `team_members_select_company` matched only the owner or the caller's
  own row, so a member listing the directory would have received
  exactly one person — themselves.

The API would have been correct and the product still broken. RLS is
the second lock on the same door, and it was locked.

**Decision:** the migration replaces both policies with member-aware
versions, and widens `managed_landlords` for admins and managers.

---

## D3 — Policy subqueries rewritten as SECURITY DEFINER functions

**Brief's SQL contained a cross-tenant read.** In the policies for
`company_events` and `company_presence` the brief wrote:

```sql
exists (select 1 from public.team_members tm
        where tm.company_id = company_id and tm.user_id = auth.uid())
```

Inside that subquery, the unqualified `company_id` resolves to the
INNER table's column, so the predicate becomes
`tm.company_id = tm.company_id` — always true. The result: any member
of any company could read every event and every presence row in the
database. The same shape appeared in the presence policy.

**Decision:** all company access questions are answered by three
`SECURITY DEFINER` functions — `company_role`, `is_company_member`,
`is_company_admin` — which resolve the effective role of a user in a
company. The policies call those instead of sub-selecting.

**Why SECURITY DEFINER:** a policy on `team_members` that asks "is this
user a member?" by sub-selecting `team_members` would recurse into
team_members' own policy, and Postgres rejects that as an infinite
recursion error. Running the lookup as the table owner breaks the
cycle without weakening the check.

---

## D4 — `company_presence` needed write policies

**Brief said:** presence table with a select policy.

**Problem:** the heartbeat endpoint upserts the caller's own row, and
the brief's policy set had no INSERT or UPDATE — the heartbeat would
have failed on every call, silently.

**Decision:** `presence_insert_own` and `presence_update_own`, both
scoped to `user_id = auth.uid()` so a member can only ever write their
own presence row.

---

## D5 — `PATCH_LOG` entry format

**Brief said:** append `{ file: '26-company-directory.sql', description }`.

**Repository format:** `PatchDescriptor` uses `{ id, description, sql, kind }`,
and the runner iterates `PATCH_LOG` applying `sql` files by name.

**Decision:** appended
`{ id: "p_2026_11_006", description: "Company workspace: …", sql: "26-company-directory.sql", kind: "schema" }`.
A `file` key would have been ignored by the runner and the migration
would never have applied.

---

## D6 — The public accept route had to be allow-listed in the middleware

**Brief said:** `POST /api/invitations/accept` is a public route, no
`withAuth`.

**Problem:** `lib/supabase/middleware.ts` answers any `/api/**` request
without a session with a 401 — before the route handler ever runs. The
public endpoint would have been unreachable.

**Decision:** the path is added to `isExternalApi`, next to the tenant
portal's `/api/portal/`, with a comment explaining that the route
authenticates with its hashed, single-use token instead of a session.

---

## D7 — The accept route uses the service-role client

**Problem:** `company_invitations` is invisible to anonymous sessions by
design (owner/admin policies only). A public route therefore cannot look
up its own invitation with the caller's client.

**Decision:** the accept route reads and writes through
`createServiceClient()`, exactly like the tenant portal's
`loadPortalData` does for its hashed access links. The security comes
from the token, not from a session.

---

## D8 — Acceptance is one transaction, not three queries

**Brief said:** "Transaction: create auth user (if needed) + team_members
row + set invitation.status='accepted'."

**Problem:** the Supabase JS client cannot run a multi-statement
transaction, and three separate calls can leave an invitee half-joined
or leave the token redeemable a second time.

**Decision:** `public.accept_company_invitation(...)` does all three in
one `SECURITY DEFINER` function, with `SELECT … FOR UPDATE` on the
invitation row. Two concurrent redemptions serialise on that lock; the
second one sees `status = 'accepted'` and fails. The function is
granted to `service_role` only.

**Also:** the function notifies the inviter, so the notification cannot
be skipped by a failure between "join" and "tell".

---

## D9 — Identity is established by password, not by email lookup

**Problem:** the brief says "if email has an auth.users row: sign them
in". Looking a user up by email requires the admin API, which has no
`getUserByEmail` in the pinned `@supabase/auth-js` version — only
`listUsers`, which is a paginated scan.

**Decision:** the accept route tries `signInWithPassword` first. A
correct password both proves ownership of the address and establishes
the session. Only if that fails does it create the account (and then
sign it in). A wrong password on an existing account surfaces as a 409
telling the invitee to sign in with their existing password — no user
enumeration beyond what holding the invitation already implies.

---

## D10 — The accept-invite page lives in the `(marketing)` route group

**Brief said:** `app/auth/accept-invite/page.tsx`.

**Repository convention:** every other auth screen lives in
`app/(marketing)/auth/…`, and `MarketingShell` deliberately strips the
marketing header and footer for `/auth/*` so the screens render as
focused, full-height tasks.

**Decision:** `app/(marketing)/auth/accept-invite/page.tsx`. The URL is
identical (`/auth/accept-invite`) — route groups do not affect URLs —
and the page inherits the correct chrome behaviour.

---

## D11 — The directory row is a single button

**Brief's markup:** a `<button>` row containing another `<Button>` for
`MoreHorizontal`.

**Problem:** a button inside a button is invalid HTML. It breaks
keyboard navigation and confuses assistive technology.

**Decision:** the whole row is one button that opens the member's
profile sheet. Every action — message, change role, remove — lives in
the sheet. No nested interactive elements, full keyboard support.

---

## D12 — "Message" opens the user's mail client

The brief asks for a "Message" action in the profile sheet. Bower has
no chat or internal messaging system. Building one would be a fake
feature with a fake backend.

**Decision:** the action is a `mailto:` link to the member's address.
The button is disabled, with an explanation, when the member has no
known address (which can happen for the owner — see D13).

---

## D13 — The company owner is synthesised into the directory

The owner of a company usually has no `team_members` row — they created
the workspace. A directory that omits the person who owns it is wrong.

**Decision:** `requireCompanyMember` returns a synthetic member for the
owner (`id: "owner:<companyId>"`, `role: "admin"`, `is_owner: true`),
and the directory query prepends them. The owner's email lives in
`auth.users`, which PostgREST cannot read, so it is fetched with the
service client as a best effort and may be `null` — in which case the
profile sheet shows no address.

**Consequence:** the owner is protected from every destructive action —
they cannot be demoted, removed, or edited, and their row is not a real
row so there is nothing to edit.

---

## D14 — Managers can invite

Section 7 of the brief locks a permission matrix where "Invite members"
is `owner: yes, admin/manager: yes`. Section 8 says "Owner or admin
only" for the invitations endpoints.

**Decision:** the locked Section 7 matrix wins. `admin` and `manager`
may invite, revoke, change roles and remove members; agents,
accountants and viewers may not. One matrix, in
`lib/company/permissions.ts`, read by the API and the UI alike.

**Also:** `accountant` is a read-only member — it can read the
directory, the calendar and its own notifications, but it cannot add to
the calendar and cannot manage anyone. This matches the SQL policy
`company_role(...) in ('admin','manager','agent')` for creating events.

---

## D15 — Response shapes

`GET /api/company` keeps its existing envelope
`{ workspace: { company, team, landlords } }`. The team rows gain the
new profile columns, and a `member` field is added describing the
caller. Nothing was removed or renamed.

`POST /api/company` now returns **410 Gone** with `moved_to:
"/api/company/invitations"`. It used to insert a `team_members` row
directly — no token, no expiry, no acceptance, no revoke — so people
who never agreed to anything ended up in the directory. The brief
specified exactly this behaviour.

`GET /api/company/members` returns `{ members, next_cursor }`. The
locked shape is `{ members }`; `next_cursor` is additive and `null` on
the last page.

---

## D16 — A violet token was added to the design system

The brief's colour map needs violet for the `admin` department and
`holiday` event chips. The repository had no violet token, and the
hard-coded Tailwind shades in the brief (`text-violet-700` on
`bg-violet-500/10`) are unreadable in the dark theme.

**Decision:** `--violet` / `--violet-foreground` added to
`app/globals.css` in both themes, and every chip uses the app's
semantic tokens (`bg-success/10 text-success`, `bg-info/10 text-info`,
`bg-warning/10 text-warning`, `bg-violet/10 text-violet`,
`bg-muted text-muted-foreground`). Same hues as the brief, correct in
both themes.

---

## D17 — The directory list is windowed above 100 members

The brief asks for a lightweight windowing approach without adding
`react-window`. The directory renders only the rows inside the viewport
(plus a six-row overscan) once the list passes 100 people, with spacer
rows above and below. Under 100 the list renders normally in the page
flow, so the common case has no scroll container at all.

---

## D18 — The directory query lives in one place

`lib/company/directory.ts` holds the directory loader, used by BOTH
`GET /api/company/members` and the server-rendered company page. Two
copies of this query would drift, and the first visible symptom would
be a member who appears in the list but 404s when you click them.

---

## D19 — The tests drive the real route handlers

`tests/company/_fake-supabase.ts` is an in-memory stand-in for the
Supabase client: it implements the slice of the query builder the
company routes use, projects the requested columns (so a test can prove
that `token_hash` never reaches a response), and applies filters,
ordering and ranges.

The route handlers are then called directly, with the middleware's
same-origin guard satisfied by setting the `host` and `origin` headers.

**What this proves:** the route code resolves the caller's own company,
filters every query by that company id, and enforces the permission
matrix — 57 assertions across authz, isolation, invitations and events.

**What it does not prove:** Row Level Security itself. RLS is enforced
by Postgres, and the policies in `26-company-directory.sql` are the
second, independent lock. They are verified by reading the SQL and by
the staging checklist in `docs/company-workspace.md`.

---

## D20 — Scope deliberately left out

- **External calendar sync** (Google, Outlook) — the brief excludes it
  for this build.
- **Company profile editing** — writing the `companies` row stays
  owner-only, and no settings UI was added for it.
- **`property_id` on events is not validated against the company's
  properties.** The foreign key validates that the property exists;
  it does not validate that the caller may attach it. Attachments are
  not surfaced in the UI yet.
- **Private-channel Realtime.** The presence channel
  (`company-presence-{companyId}`) is a public channel on the anon key,
  which is the Supabase default. A member who knows a company id could
  observe that company's presence. The data is low-sensitivity (who is
  online), and the database fallback — the only path that carries
  identity — is protected by RLS. Locking this down properly means
  `realtime.messages` policies and private channels, which is a
  separate, riskier change. It is recorded in `BLOCKED.md`.

---

# DECISIONS — Design and product upgrade (phase two)

The second pass was not about adding features. It was about the two
questions the team actually asked: *"does this feel premium and alive,
like Slack or Notion?"* and *"can a person edit their own details?"*.
The design references were captured and read before any code was
written; the decisions below are the ones that were not obvious.

---

## D21 — Motion is native CSS, and there is no `motion` dependency

The brief asked for motion work "with plugins like motion and
hallmark". Neither exists in this environment: `mcode-tools connector
tools` lists 17 media tools and no motion or animation connector, and
the repository has no animation library — no Framer Motion, no GSAP,
no Lenis.

Adding a dependency was possible but not free: a 30–50 kB runtime cost
on every dashboard route, an API surface to learn, and a build-time
risk on a codebase that currently ships with zero animation libraries.

What the upgrade actually needed was not a physics engine. It was a
small, consistent vocabulary of entrances and easings, applied where a
person is looking. That is a few dozen lines of CSS.

**Decision:** implement the motion layer natively in `app/globals.css`
— two easing curves (`ease-expo` for arrivals, `ease-spring` for
responses), named entrance classes (`anim-row-in`, `anim-bloom`,
`anim-breathe`, `anim-pop`, `anim-notify-in`, `anim-shimmer`), and
`prefers-reduced-motion` honoured globally.

**What this costs:** nothing at runtime. **What it gives up:** scroll-
linked parallax, layout animations, and spring physics on layout
changes — none of which the product needed.

---

## D22 — One structural ink surface, not a new palette

The temptation with "more colour" is to repaint everything: a new
primary, twelve new accent hues, a new background. That is how a
product ends up looking like a theme rather than a brand, and it
invalidates every existing component at once.

The reference captures pointed somewhere more disciplined. Slack's
authority comes from one dark aubergine structural surface inside an
otherwise bright product; Notion's from restraint; Linear's from a
single dark canvas and one accent. In each case the *dark* is the
signature, and the colour is spent on signal — who is online, what
type of event this is, which team someone is in.

**Decision:** add one deep brand-ink surface (`--brand-ink`, a
near-black with a green cast) and use it in exactly three places:
the company band at the top of the workspace, the header of the
invitation email, and the team section of the marketing site. Every
other colour is *signal*, not decoration: presence is green,
departments take one hue each, event types take one hue each.

**Why not more:** a list where every row is a different colour stops
being scannable. The colour has to mean something for the colour to
be worth anything.

---

## D23 — The invitation email is sent by Resend, not by Supabase

The brief's question was direct: *"what are the emails sent? is it
Supabase? how are the invites opened?"* The honest answer is that the
two jobs belong to different systems, and pretending otherwise would
have produced a broken invitation.

**Supabase Auth owns the account and the session.** It also sends its
own auth email — confirmation, recovery, magic link. But its default
SMTP relay is capped at roughly 2 emails per hour, only sends from
project-team addresses, and is explicitly not for production traffic.
Moving it to a custom SMTP provider (Resend, SES, Postmark, Brevo)
raises that to about 30 per hour. That move is recorded in
`BLOCKED.md` because it is an account-level change in the Supabase
dashboard, not a code change.

**The invitation email cannot be a Supabase template.** A company
invitation is redeemed with a hashed, single-use, expiring token that
the route verifies itself — and that token has to ride in the link.
Supabase's own invitation template cannot carry a company token, and
`inviteUserByEmail` sends Supabase's template, not ours.

**Decision:** Resend owns the invitation email. `lib/email/send.ts`
posts to the Resend API over plain `fetch` — no new dependency, since
the app has no reason to carry an SDK for one HTTP call. The message
body is `lib/email/templates.ts`: a table-based, inline-styled HTML
email that survives Gmail and Outlook's CSS stripping, with a
plain-text alternative, a dark-safe ink header, and the acceptance
link both as a button and as a fallback URL.

**Acceptance:** the invitee opens a link, signs in (or signs up), and
the membership is created by one atomic SQL function
(`accept_company_invitation`, `FOR UPDATE`, single-use guaranteed).
The raw token is never logged and never returned by an API.

**Failure mode:** with no `RESEND_API_KEY` configured, the send is
skipped and the acceptance link is written to the server log. The
invitation still exists in the database and can still be redeemed. A
missing API key must not lose an invitation.

---

## D24 — Two records for one person, and a trigger that stops escalation

"Can these profiles be modified?" splits into two different questions
that had been answered with one model.

A person's *own* details — name, photo, phone, job title — belong to
them. Their *company* record — role, department, status — belongs to
the company, and must not be editable by the person it describes.

**Decision:** two records, kept in step.
`user_profiles` holds the personal record and is self-editable.
`team_members` holds the company record and is editable only by an
admin. `GET /api/profile` and `PATCH /api/profile` expose only the
personal fields — role, status, company and user id are not in the
allowlist, so a self-escalation attempt is dropped at the route
before it reaches the database.

**The second lock is in the database.** A `guard_team_member_self_update`
trigger rejects any `UPDATE` on `team_members` that changes `role`,
`status`, `company_id` or `user_id` for the row belonging to the
acting user. The route allowlist is the friendly layer; the trigger is
the one that holds when someone forgets it.

**The avatar** is uploaded to the public `avatars` bucket under a
folder named for the user's id, with policies that let a user write
only their own folder. 4 MB cap, JPG/PNG/WebP/GIF.

---

## D25 — The public site gets one colour wash and one dark band

"More colour" on a marketing site is easy to overdo. A page where
every section has its own gradient reads as a template, not a brand.

**Decision:** the public site stays warm cream and calm, with exactly
two moments of saturation:

1. **The hero** gets a soft ambient field — a wide, slow-drifting
   wash of green, blue and amber behind the hairline grid. It moves
   on a 30-second cycle, which is long enough that the eye never
   catches it moving and short enough that a page left open does not
   feel like a photograph.
2. **The team section** is the one dark band on the page, and it
   carries the real product surface — the ink band, the presence dots,
   the department chips — rather than a picture of it.

Everything else keeps the existing rhythm: light section, muted
section, light section. The primary action gained a light source
(`btn-sheen`) and a glow so it reads as a physical button instead of a
flat block of green.

---

## D26 — The marketing copy for the company feature was wrong

`lib/content/marketing.ts` described the company feature as: *"Multi-
landlord books and role-based team access are in development, not
available today."* That was true when it was written and false once
the workspace shipped. Leaving it would have been the worst kind of
bug — a marketing site that undersells the thing you just built.

**Decision:** rewrite the `company-view` entry to describe what the
product actually does now — directory, roles, invitations, presence,
calendar, notifications — and point the homepage's new team section
at it.

The general rule this sets: a marketing page is a claim about the
product, and every claim in it is a promise. If the product changes,
the copy changes in the same build.

---

## D27 — Three defects found by looking at the rendered product

The design pass was checked by screenshotting the real screens, not by
reading the code. That found three bugs that a code review had missed.

### The stand-in Supabase client had no `channel`

`lib/supabase/client.ts` falls back to a dummy client when the
environment variables are missing. The dummy had `auth`, `from` and
`storage` — but no Realtime surface. Three features open a channel on
the browser client: presence, the notification bell and the company
calendar.

So `supabase.channel(...)` threw `supabase.channel is not a function`
inside a `useEffect`, the error boundary caught it, and the whole
workspace was replaced with "Something went wrong" — because the
notification bell could not subscribe.

**Decision:** the stand-in now covers the whole client surface
(`channel`, `removeChannel`), and all three call sites wrap channel
creation in a `try`/`catch`. A live update that cannot connect
degrades to "needs a refresh", never to "no page".
`tests/company/resilience.test.ts` holds the line.

### The notification list was wider than its sheet

The scroll container used `-mx-6` so the sticky day header could span
the full width of the sheet. The side effect was that every row sat
24px outside the sheet on each side: the severity rail was drawn off
the left edge of the sheet — invisible, so nobody noticed it was
missing — and on a phone the timestamp and the unread dot were cut in
half at the right edge of the screen.

**Decision:** only the sticky header bleeds now (`-mx-6` on the
header, not on the container), and the container clips it with
`overflow-x-hidden`.

### The avatar hash only used the last letter of the name

`hash = hash * 31 + charCodeAt(i)` leaves the low bits of the hash in
reach of the final character, and the palette index was `hash % 8`.
"Brian Kiarie" and "Joseph Mutiso" landed on the same blue; a
directory of five people came out as two blues and two pinks. It reads
as a bug, not as a coincidence.

**Decision:** FNV-1a with one avalanche step, and a twelve-hue palette
ordered so neighbouring slots contrast — two people on adjacent slots
get opposite colours rather than two shades of the same one.

**The general rule:** a screenshot catches what a type-checker cannot.

---

# DECISIONS — "Nocturne" (the third pass, the platform repaint)

---

## D28 — The palette is pine, lime and mint, and the logo already knew

The brief for this pass was blunt: the website reads generic, make it
read louder, do the homework on premium references, and use two primary
colours plus one secondary.

The most useful thing the research produced was not a palette — it was
a realisation about the existing logo. The brand mark is **two nested
arches with a dot in the centre**: a doorway, in deep green, with a
lowercase Fraunces wordmark closed by a coloured full stop.

Bower's palette had always been two colours. The pages had never used
them. The logo was the design system, and the site was a different
brand wearing the same name.

**Decision:** "Nocturne" — pine ink `#07231C` (structural), lime
`#D8F25C` (the loud accent), mint `#34E0A1` (the live signal), on a
warm cream canvas `#F4F3EC`.

The logo's centre dot became lime, so the smallest element of the
identity and the largest one carry the same colour. The mark's arch
gradient moved to pine.

**Why this and not something else:** the 2026 references agree on the
rules — one accent, used at about 5% of the viewport; brand and
functional palettes kept apart; real dark mode as a baseline; a serif
doing the headings. Applying those to Bower's own colours produces a
system that is recognisably Bower and recognisably 2026, rather than a
copy of Linear's purple.

**Documented in full in `docs/design-system.md`.**

---

## D29 — `primary` is the action colour; `pine` carries brand text

Lime is a light colour. It is superb as a button background with a
near-black label, and completely unreadable as body text or a link on a
cream card.

There are 234 `text-primary` usages in the repository. Repainting them
by hand would have been unreviewable; repainting them by rule would have
been unsafe.

**Decision:** split the roles.

- `--primary` is **lime** — the action colour. Always paired with
  `--primary-foreground` (pine ink). This is the button.
- `--pine` is a **new token** — the brand colour for text, icons,
  outlines and progress fills, where lime cannot be used.

A mechanical transform moved every `text-primary` and `border-primary`
to `pine` (190 and 56 occurrences) and deliberately left all 73
`bg-primary` usages alone, because those are buttons and they want to
be lime. `text-primary-foreground` was excluded by a negative lookahead
so the 44 button-label usages were untouched.

**The rule it exposed:** lime can be a button, a marker, a dot on a
dark surface, or a wash behind a pine icon. It cannot be a progress
fill, a table rule, a chart bar or a link. Progress bars, chart fills
and the loading skeleton moved to pine.

---

## D30 — No accent picker

The 2026 research is explicit that accent customisation is now a
baseline expectation, and it would have been cheap: a `data-accent`
attribute on `<html>` and three blocks of CSS.

**It was left out on purpose.** The brief asked for two primary colours
and one secondary — a decided palette, not a configurable one. A
product that lets you recolour itself looks like a template, and the
value of choosing pine, lime and mint is that they are chosen.

**What did ship** is the other half of the same expectation: a real,
reachable theme switch in the product's top bar (Light / Dark / System),
backed by `next-themes`, with the dark theme re-tuned rather than
inverted.

**The rule:** the theme changes the canvas. The brand does not change.

---

# Pass four — the palette revert and the structural rebuild

## D31 — The lime/pine palette is reverted; forest and clay return

The "Nocturne" palette (D29, D30) was chosen deliberately and built
mechanically, and it was still wrong. Two reasons, and the second is the
one that matters:

1. **A light accent cannot do five jobs.** Lime was the action colour,
   so it could not also be a link, a progress fill, a chart bar and a
   piece of type. The "lime rule" in D29 exists only because that
   constraint is expensive — every lime usage that was not a button had
   to be re-routed to pine, and the dashboard ended up with a progress
   bar, a collection rate and a chart in three different greens.
2. **It changed nothing structural.** The dashboard was still twelve
   boxes. Recolouring a card buffet does not make it a console, and
   shipping a palette that reads as a template is worse than shipping a
   plain one that reads as a product.

**Decision:** revert to the original palette — forest `#17624A` as
`--primary`, clay `#B5764A` as the single warm accent, cream `#F7F4EC`
as the canvas. The deep-forest `--brand-ink` surface is kept (it is
structure, not colour) and the lime band becomes a clay band, the mint
band becomes a sage band.

**How:** the same mechanical transform, run in reverse. 187 `text-pine`
→ `text-primary`, 56 `border-pine` → `border-primary`, the `brand-lime`
token renamed to `brand-clay`, `band-lime` → `band-clay`, `band-mint` →
`band-sage`, `marker-lime` → `marker-clay`. 98 files. The `--pine` and
`--brand-lime` tokens were removed entirely so neither can creep back.

**The rule that replaces the lime rule:** the primary is dark, so it can
be an action, a link, a progress fill, a chart bar and type at the same
time. One accent, no exceptions, no workarounds.

---

## D32 — The dashboard is three surfaces, not twelve

The dashboard opened with four stat cards, a second row of four
attention tiles, a third row of four portfolio tiles, two donut charts
and three more panels. Every object had the same weight, so the page
could not say what to do first.

**Decision:** rebuild it as an operating console with three surfaces.

- **The pulse** — one ruled strip of six numbers (`pulse-strip.tsx`).
  Read across, not down.
- **The queue** — the work that is waiting, one dense `h-14` row each,
  ordered by what it costs to leave it, with a severity rail on the
  leading edge (`work-queue.tsx`). Each row is one button.
- **The rail** — portfolio health, service priority and activity: the
  context around the work (`portfolio-rail.tsx`).

**Three things that came out of it:**

- The lease feed moved *into* the queue, so a row can name a person
  ("Grace Njeri — Westlands Annex, 21 days") instead of counting them.
- Recharts is no longer imported by the dashboard. The six-month history
  is a pair of 14px bars per month; the full chart stays in Reports,
  where exploration is the point. A dashboard is a decision surface.
- The occupancy donut and the expense donut were removed. One ring
  (occupancy, the ratio a landlord checks first) and a horizontal
  priority bar replaced them.

**The rule:** if a panel does not answer a question the person arrived
with, it does not go on the dashboard.

---

## D33 — The public site opens with the ledger

The hero was a framed screenshot of the product. A screenshot has to be
trusted, and it looks like every other SaaS hero.

**Decision:** open with the **rent ledger** — a real HTML table of
property, tenant, amount due, amount paid and status
(`components/marketing/rent-ledger.tsx`). It is the most characteristic
thing about running a portfolio, it is the product's actual subject, and
a row that says "KSh 20,000 of 52,000" argues for itself.

**Two supporting changes:**

- The three equal feature cards became a **day in the life** — four
  moments along a spine (`day-spine.tsx`). The order a landlord works
  in is the information; a row of three cards says nothing about order.
- The eight-cell catalogue grid became a **hairline index** — two columns
  of ruled rows. A table of contents, not a wall of tiles.

The marketing product preview was rewritten to mirror the new dashboard
architecture, so the page shows the real thing rather than a picture of
an older thing.

---

## D34 — No accent picker, still

Unchanged from D30 and now doubly justified: the palette is the brand,
and the theme switch (Light / Dark / System) already covers the one
variable a user legitimately wants to change.

---

# Pass five — the landing page, rebuilt as an editorial document

## D35 — The marketing site was still a template

Pass four fixed the dashboard and reorganised the landing page's content.
The page was still the same **arrangement**: a centred headline, two
buttons, a centred proof row, then a stack of "heading + paragraph +
screenshot on one side" sections that alternated left and right, six
times, inside one centred container.

Researching what actually ships in 2026 (v0.dev, Linear, Attio, Vercel,
Raycast, Ramp, Resend, Cursor — captured live to `/workspace/refs3/`)
turned up a consistent set of structural moves, and none of them were in
that page:

| Reference | What it does |
|---|---|
| **Linear** | Headline **left-aligned**, product **full-bleed and cropped by the fold**. No centred anything. |
| **Vercel** | Three-column asymmetric hero: headline left, mark centre, three short lines right. Enormous whitespace. |
| **Attio** | Product framed but **cut by the fold**, so the screen ends mid-document. |
| **v0.dev** | The product *is* the hero — the first thing on the page is the thing you would use. |
| **Ramp** | Bento with size as hierarchy, uniform gutters. |
| **Anthropic / Notion / PostHog** | The editorial counter-programming camp: cream, serif, whitespace. |

The conclusion: **the centred hero with a framed screenshot is the thing
that has to go.** Not the colours, not the copy — the arrangement.

## D36 — The hero is a ledger that runs off the screen

The hero is now an editorial grid:

- The headline sits in the **left five columns**, left-aligned, aligned
  to the navigation's own container edge (a rule + label above it, not a
  pill).
- The **rent ledger** occupies the right seven columns and **bleeds off
  the right edge of the screen** — the `status` column is cut by the
  viewport, so the first screen ends mid-statement.
- The hero is exactly **one screen tall** (`100svh - 6.5rem`), so the
  ledger is always cut by the fold, at every viewport height.

The ledger is a real `<table>` with sixteen rows. A product screenshot has
to be trusted; a row that says "KSh 20,000 of 52,000" argues for itself.

`.bleed-right` is the utility that makes this work: it pulls a grid
column past the container's content edge by exactly the distance to the
viewport edge, so the element ends flush with the screen.

## D37 — Three new editorial devices

`components/marketing/editorial.tsx`:

- **`LedgerTicker`** — a full-bleed row of real rent rows that scrolls
  edge to edge. It is the only ambient motion on the site and every item
  in it is information. Two identical copies of the row list, so the
  loop is seamless.
- **`Manifesto`** — one enormous line in the display serif on the ink
  surface, with a narrow column of three facts beside it. The page needs
  somewhere to make a claim it has already earned, and it needs to be a
  *different shape* from the sections around it.
- **`RuledMatrix`** — a hairline grid of capabilities that runs to the
  edges of the screen, uniform rules, no floating cards.
- Plus **`PriceTable`** and **`RuledFaq`**, both edge-to-edge ruled
  documents. The pricing page stopped being a pricing card and became a
  spec sheet.

## D38 — What was removed

- The centred hero. The pill eyebrow. The centred proof row.
- The alternating 50/50 split-with-screenshot, which appeared six times.
- The floating capability grid, the floating pricing card, the floating
  FAQ card.
- `Section`'s `band` prop is still there for the sub-pages, but the home
  page no longer uses it — the rhythm now comes from full-bleed bands,
  ruled matrices and the ink manifesto, not from alternating colours.

## The lesson, again, sharper

Two passes of "reorganising" did not change the page, because the
arrangement was the thing. **Changing what a page says is not changing
what a page is.** The device that actually changed it — bleeding a
document off the edge of the screen and cutting it by the fold — is a
thing no centred-hero template has, because it requires giving up the
container.

---

# Pass five — the public site becomes the front door

## D39 — The public site is a different room, not a reskin

The workspace is bone, forest and clay: warm, quiet, built for a landlord
staring at a ledger. The public site is now a deep navy canvas
(`#071F32`) with light panels (`#E4ECF1`) floating on it and exactly one
action colour — mint (`#34F5C5`).

The rule that made this work is the same one that governs the product:
**one accent, no exceptions.** Mint is the action, the link, the number,
the progress fill and the type. Nothing else is saturated.

Two palettes in one company is not a contradiction — it is a front door
and a room behind it. The `/brand` page now documents both, because a
brand page that only described the old one would have been a lie.

## D40 — Letter.ai's structure, not just its colour

The brief was to clone Letter.ai in design *and* structure. That meant
copying devices, not swapping a palette:

| Letter.ai | Bower |
|---|---|
| Announcement bar in the accent colour | Same — mint band above the nav |
| Pill navigation floating on the canvas | Same — `max-w-[1240px]`, `h-14`, `rounded-full`, blur |
| Centred hero over a darkened full-bleed image | Centred hero over the darkened product, cropped by the fold |
| Light trust panel with a logo wall | Same — a light panel with East African markets |
| One enormous number, centred, inline in a sentence | Same — `BigStatement` |
| Hairline accordion of feature rows | Same — `FeatureAccordion` |
| Testimonial carousel, centre card lit, sides running off the edge | Same — `QuoteRail` |
| Full-width light sheet with a rounded top | Same — `PrivacySheet` |
| Two-column FAQ | Same — `FaqSplit` |
| White closing band with the product | Same — `ClosingLight` |

The hero's "darkened image" is the part that needed adapting: Letter has
a stock photograph, Bower has a product. A light interface behind white
type is unreadable, so the dashboard preview sits under an 82% navy
scrim with a 2px blur. It reads as depth of field, and the copy wins.

## D41 — Satoshi, self-hosted

Letter's typeface is Satoshi. So is the public site's now, self-hosted
from Fontshare at three weights (400/500/700) in `app/fonts/`. The
workspace keeps Fraunces (`--font-bower-display`) for brand moments and
the system sans for chrome.

`next/font/local` handles the wiring; `--font-bower-sans` is applied to
`.bower-marketing` only, so the workspace is untouched.

## D42 — The theme tokens are re-pointed, not rewritten

Nineteen interior pages are written against the theme tokens
(`text-foreground`, `bg-card`, `border-border`, `text-muted-foreground`).
Repainting the canvas to navy would have left every one of them with
near-black text on a near-black background.

Because `@theme inline` maps the utilities straight onto the variables,
the fix is to re-point the tokens **inside `.bower-marketing`** rather
than to rewrite nineteen pages. `text-foreground` then resolves to white
on the public site and to near-black in the workspace, with no per-page
edits.

The one thing that must not be re-pointed is the product itself. The
dashboard previews are windows into the workspace, so they carry a
`.bower-product` class that re-declares the cream/forest palette. Without
it the previews would turn navy and stop looking like the product they
are showing.

**A contrast audit is worth more than a screenshot here.** The first
audit found all nineteen pages failing. After the re-point, three remain,
all of them 6.5px labels inside the product previews that match the real
workspace exactly — a 4.48:1 against a required 4.5:1, inherited from
the product's own palette and deliberately not "fixed", because the
preview has to look like the product.

## D43 — What still needs a human

The pass wrote the structure and the honest facts. It could not write
the proof.

- The three testimonial quotes are **placeholders**. They read as real
  people with real portfolios. They must be replaced before launch.
- The trust panel's "Trusted by hundreds of landlords and agencies
  across East Africa" and its eight city marks are marketing claims the
  company has to stand behind.
- The "97%" collection rate is quoted from Bower's own published
  resource; it is a rate, not a guarantee, and the page should say so
  if it is going to keep using it.

The Forrester Wave announcement that Letter carries was replaced with a
true one — M-Pesa STK prompts — because Letter's award is Letter's.

## D44 — The Company section reads a schema, not a wish

The company workspace was unreachable and reported it as a settings
problem. `requireCompanyMember()` throws `CompanyAuthError` for every
failure — no company, not a member, **and the table not existing** —
and the page answered all three with the same "your workspace is not
ready" and the same "Open company settings" button.

The repository already had the primitive to tell them apart:
`isMissingTableError()` in `lib/api/index.ts`, which recognises
`42P01` and `PGRST205`. The company code never called it.

`lib/company/schema.ts` now probes every table **and every column** the
company section touches, and classifies:

- table missing (`42P01` / `PGRST205`)
- column missing (`42703` / `PGRST204`), naming the column
- everything else — a permission error is not a schema problem

A column check matters as much as a table check, because the company
schema was installed in two patches: a database can have the tables
and not the later columns. A table-only check would call that database
healthy.

The page then has three honest states — schema missing (name the patch),
no workspace (create it here), invitation pending (accept it) — and
none of them sends anybody to Settings.

## D45 — The workspace is created where it is needed

`POST /api/company/workspace` creates the company and the owner's
membership row, idempotently. It exists because of a loop: Settings
asked for a company name on a page with seven tabs and none of them
called "company", and a person who never found the field never got a
workspace — so the whole section looked abandoned.

The name falls back to the profile, then to something a person
recognises as their own. A second call returns the existing workspace
rather than creating a rival one.

## D46 — Allocation is a table, not a column

`managed_landlords.manager` was a free-text field. A landlord can have
one lead and several people helping, so a column cannot hold the truth.

`landlord_assignments` is the source of truth, with a partial unique
index enforcing one lead per landlord — a database guarantee rather
than an application convention, so a race between two admins cannot
produce two leads. `managed_landlords.lead_member_id` is a denormalised
convenience pointer kept in step by the application.

Only a **lead** assignment carries units. A support assignment is
presence, not capacity — otherwise somebody helping on six portfolios
would read as carrying six.

## D47 — Capacity is relative, and the answer is deterministic

`suggestAssignee()` picks the eligible person with the most room
**relative to their ceiling**, not the fewest units. An agent with a
ceiling of 60 and 30 units is emptier than a clerk with a ceiling of
20 and 15 units, even though the clerk has fewer units.

Ties break on absolute units and then on name, so the same company
gets the same answer on every load. A suggestion that changes when the
page reloads is not a suggestion anybody trusts.

A portfolio too big for anybody is still assigned, and flagged. A
portfolio of two hundred units still needs an owner; the flag is what
the board turns into a warning.

`rebalancePlan()` offers the **smallest** portfolio first — it is the
cheapest change that fixes the problem — and keeps going until the
person is back under their ceiling. Whole portfolios move. Splitting
one landlord between two people is representable, and nobody wants to
explain that to a landlord.

## D48 — Supabase is the only application database

Supabase Postgres is the single source of truth for Bower application data.
Firebase Authentication supplies user identity; Supabase validates Firebase
tokens through its third-party auth integration. All application queries,
mutations, storage access and row-level authorization are built around the
Supabase project configured in the deployed Vercel environment.

The former standalone Postgres/Neon path was an obsolete parallel design. It
created a second schema, a second authorization model and conditional runtime
branches. That path is being removed. New work must not add a standalone SQL
driver, `DATABASE_URL`/ `POSTGRES_URL` fallback, or a second migration system.

The live Supabase schema is authoritative. Before adding constraints or
backfilling data, inspect existing records and preserve unknown or legacy
relationships as explicitly unverified rather than fabricating business facts.

## D49 — The metric row is a strip, and there is one accent

Every dashboard page opened with a grid of `StatCard`s. Each card was
a rounded panel with its own border, its own shadow and a coloured
icon tile, and the pages passed four different accent colours — four
hues side by side, matching nothing.

`StatCard` is now a **cell**: no border of its own, no shadow, no
coloured tile, and the icon is a small monochrome glyph beside the
label. The wrapper on thirteen pages became one ruled strip with
hairline dividers, and on a phone the strip is two columns wide
instead of one box per metric stacked down the screen.

This is the pattern the dashboard overview already used
(`PulseStrip`), so the workspace speaks one language. A page that
opens with four equal boxes has no hierarchy, and no amount of colour
creates one.

## D50 — A notification is a sentence

The old feed was, per event: a coloured dot, a heading, a paragraph and
a type chip. Four boxes per event, and the shape of a design system
rather than the shape of an activity.

Every serious product converged on the same answer — an event line
answers **who did what to what**, in that order, and the eye learns
where to look. `lib/notifications.ts` splits every notification into
actor / action / object, and one shared `ActivityFeed` renders both
bells, so a notification looks the same wherever a person meets it.

The storage side follows: `notifications` gained `actor_user_id`,
`actor_name`, `entity_type`, `entity_id` and `audience`.

## D51 — Motion comes from a published system, not from taste

`app/globals.css` now carries the Material 3 Expressive spring
vocabulary — published, named, two kinds of movement (spatial, which
overshoots, and effects, which never does) and three speeds each —
instead of hand-tuned easings scattered through the codebase.

Bower uses **expressive** for anything a person touches and
**standard** for anything that happens on its own.
`prefers-reduced-motion` is still honoured globally.

## D52 — The patch runner needed a helper, and the command needed the right id

Two things in the operator path were broken, and both failed silently —
which is worse than failing loudly, because a silent failure looks exactly
like a successful one.

**The command named the wrong thing.** `patch_ids` are matched against the
patch log, so `{"patch_ids":["26-company-directory.sql"]}` filtered every
patch out and the runner answered `{"ok":true}` having applied nothing.
The command now emits patch ids (`p_2026_11_006`), and the runner rejects
an id that matches no patch instead of returning an empty success.

**The runner could not have written SQL.** PostgREST cannot execute a
multi-statement script, so the runner calls `public.exec_sql` once per
statement. That function did not exist — and the runner was calling it
with the *session* client, which is the `authenticated` role. A function
that has to bypass RLS must never be callable by that role.

So `supabase-setup/00-admin-exec-sql.sql` creates it, granted to
`service_role` only, and the runner uses the service-role client. It is
installed once by hand in the SQL editor, because it cannot install itself.

**The splitting is tested against the real files.**
`lib/sql/split-statements.ts` splits a script on top-level semicolons
only: a semicolon inside a literal, an identifier, a dollar-quoted body
or a comment is not a boundary. The test round-trips both company patch
files — splitting and rejoining must reproduce the file exactly. A
mis-split would turn `create table` into `create`, and the patch would
die halfway with the database in a state that no file describes.

## D53 — One authorisation surface for chat

The writes go through the app's routes; the live feed is `postgres_changes`
on the table, which enforces the table's own RLS per subscriber.

A private broadcast channel was the other option and it was rejected: it
would have meant a **second** answer to "who may read this" — a
`realtime.messages` policy that could drift from the table's — and a
dependency on a project setting whose value is unknown, and which also
governs the presence and calendar channels that already exist.

The chat topic is deliberately **not** private either. RLS already decides
who receives a row; a private topic would add a second answer to the same
question.

## D54 — Unread is derived, never counted

There is a per-member read cursor in `company_channel_reads`, and the
unread count is the number of messages after it.

A counter has to be kept in step with the messages by every writer, and
the day one writer forgets is a badge that never clears. Nothing here can
drift: the count is a query, not a number somebody maintains.

## D55 — The chat loaders live in a library, not in the route files

`lib/company/chat-store.ts` holds the column lists and the loaders; the
routes are thin.

The plan had `CHANNEL_COLUMNS` and `loadChannel` exported from
`app/api/company/channels/[channelId]/route.ts`, with the message routes
importing them from there. A Next.js route module may only export HTTP
methods and route configuration, so a shared constant exported from one is
a type error waiting for the day the build stops ignoring type errors.

It also puts the database behind a route file, which is the opposite of
the house rule: `lib/company/directory.ts` already holds the directory
query for exactly this reason — the API and the server page must never
drift. `lib/company/chat.ts` stays pure (the policy) and stays safe to
import from a client component; `chat-store.ts` does the I/O and is not.

## D56 — A landlord's channel is archived, never deleted

`DELETE /api/company/channels/[id]` removes a company channel and its
messages outright — it is an admin's job, and it is the one place the
platform erases a conversation.

It refuses a **landlord** channel with a 409. A landlord channel belongs
to the landlord record: the trigger creates it, and the trigger archives
it when the landlord goes. Deleting it from the app would destroy the
conversation for good and nothing would bring it back — the trigger only
fires when the landlord is inserted or renamed. So a landlord's channel is
closed by archiving it, which keeps the history.
