# Company chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chat as the fourth Company surface — company channels and one per landlord, messages, @mentions that notify the person, derived unread counts, and live updates.

**Architecture:** The browser writes through the app's own API routes, which enforce the permission matrix and resolve mentions server-side. Live updates arrive over Supabase `postgres_changes`, which enforces the `company_messages` RLS policies per subscriber. One authorisation surface — the table's own policies — decides both REST reads and live delivery.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Supabase (PostgREST + Realtime), Tailwind v4, zod, vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-company-chat-design.md`

## Global Constraints

- **No new npm packages.** `package-lock.json` must stay byte-identical.
- **Supabase Postgres is the only application database.** All company and chat data uses the same RLS-governed Supabase workspace model.
- **New SQL ships as a numbered patch file** in `supabase-setup/`, registered in
  `lib/system.ts` as `p_2026_12_002`. DDL is never applied from the build
  environment — the patch is applied by a human with database access.
- **Every route resolves the company with `requireCompanyMember` and filters every
  query by `company_id`.**
- **Every permission decision comes from `lib/company/permissions.ts`.** No route
  and no component hard-codes a role check.
- **Degrade, never break.** A missing table, a missing RPC, a failed Realtime
  subscription or a failed notification write must not take a surface down.
- **Rows, not cards.** Dense rows, hairline dividers, one accent. No card grid.
- **Motion uses the Material 3 Expressive spring tokens** in `app/globals.css`.
  `prefers-reduced-motion` is honoured globally.
- **No secrets in any file.** No keys, no `.env` values.
- **This repository has no git history.** There is no `git commit`; each task ends
  with a checkpoint that runs the test suite instead.

---

## File Structure

**New files and their single responsibility.**

| File | Responsibility |
|---|---|
| `lib/company/mentions.ts` | Parse `@tokens` out of a body and resolve them to members. No I/O. |
| `lib/company/chat.ts` | Pure chat policy and shaping: unread derivation, day grouping, slug derivation, who may post where. No I/O. |
| `supabase-setup/28-company-chat.sql` | The whole schema: tables, indexes, RLS, helpers, trigger, RPC, publication. |
| `app/api/company/channels/route.ts` | `GET` the channel list with unread counts; `POST` create a channel. |
| `app/api/company/channels/[channelId]/route.ts` | `GET` a channel with a page of messages; `PATCH` rename/archive; `DELETE`. |
| `app/api/company/channels/[channelId]/messages/route.ts` | `POST` a message. |
| `app/api/company/channels/[channelId]/messages/[messageId]/route.ts` | `PATCH` edit, `DELETE` soft-delete. |
| `app/api/company/channels/[channelId]/read/route.ts` | `POST` move the read cursor. |
| `app/dashboard/company/chat/page.tsx` | The server page: resolves the company, renders the surface. |
| `components/company/chat-surface.tsx` | The client surface: owns the channel list, the open channel, the subscription. |
| `components/company/channel-list.tsx` | The channel list and its unread badges. |
| `components/company/message-list.tsx` | The conversation. |
| `components/company/message-composer.tsx` | The composer and the `@` member list. |
| `tests/company/chat.test.ts` | Pure logic: unread, grouping, slugs, posting policy. |
| `tests/company/chat-mentions.test.ts` | Mention resolution. |
| `tests/company/chat-authz.test.ts` | Route authorisation and cross-company isolation. |

**Existing files that change.**

| File | Change |
|---|---|
| `lib/company/permissions.ts` | Six new actions. |
| `lib/company/types.ts` | `CompanyChannel`, `CompanyMessage`, `chat_mention` in the notification union. |
| `lib/notifications.ts` | `chat_mention` in `ACTIVITY_ICON`. |
| `lib/system.ts` | Register `p_2026_12_002`. |
| `app/api/company/workspace/route.ts` | Create the three company channels. |
| `components/company/company-nav.tsx` | Add the Chat tab. |
| `components/dashboard/activity-feed.tsx` | Render a mention as actor–action–object. |
| `tests/sql/split-statements.test.ts` | Include the new patch file in the round-trip. |
| `BLOCKED.md`, `DECISIONS.md`, `docs/company-workspace.md` | Record the design and the open items. |

---

### Task 1: The permission matrix and the shared types

**Files:**
- Modify: `lib/company/permissions.ts`
- Modify: `lib/company/types.ts`
- Test: `tests/company/chat.test.ts`

**Interfaces:**
- Consumes: nothing. This is the first task.
- Produces: `can(role, "read_chat" | "post_message" | "create_channel" | "manage_channel" | "delete_channel" | "delete_any_message")`;
  the types `CompanyChannel`, `CompanyMessage`; `CompanyNotificationType` gains
  `"chat_mention"`.

- [ ] **Step 1: Write the failing test**

Create `tests/company/chat.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { can } from "@/lib/company/permissions"

describe("chat permissions", () => {
  it("lets every member read chat", () => {
    expect(can("admin", "read_chat")).toBe(true)
    expect(can("manager", "read_chat")).toBe(true)
    expect(can("agent", "read_chat")).toBe(true)
    expect(can("accountant", "read_chat")).toBe(true)
    expect(can("viewer", "read_chat")).toBe(true)
  })

  it("lets everybody but a viewer post", () => {
    expect(can("admin", "post_message")).toBe(true)
    expect(can("manager", "post_message")).toBe(true)
    expect(can("agent", "post_message")).toBe(true)
    // An accountant is read-only on the calendar but may talk here.
    expect(can("accountant", "post_message")).toBe(true)
    expect(can("viewer", "post_message")).toBe(false)
  })

  it("lets only admins and managers run the channels", () => {
    expect(can("admin", "create_channel")).toBe(true)
    expect(can("manager", "create_channel")).toBe(true)
    expect(can("agent", "create_channel")).toBe(false)
    expect(can("admin", "manage_channel")).toBe(true)
    expect(can("manager", "manage_channel")).toBe(true)
    expect(can("agent", "manage_channel")).toBe(false)
  })

  it("reserves deletion for an admin", () => {
    expect(can("admin", "delete_channel")).toBe(true)
    expect(can("manager", "delete_channel")).toBe(false)
    expect(can("admin", "delete_any_message")).toBe(true)
    expect(can("manager", "delete_any_message")).toBe(false)
    expect(can("agent", "delete_any_message")).toBe(false)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/company/chat.test.ts`
Expected: FAIL — `can("viewer", "read_chat")` is `false` because the action
does not exist yet.

- [ ] **Step 3: Add the six actions to the matrix**

In `lib/company/permissions.ts`, extend the `CompanyAction` union:

```ts
  /* Chat. */
  | "read_chat"
  | "post_message"
  | "create_channel"
  | "manage_channel"
  | "delete_channel"
  | "delete_any_message"
```

And add the rows to `PERMISSION_MATRIX`:

```ts
  // Chat is a discussion space, not a work surface. Everybody who is
  // in the company may read it; everybody but a viewer may write.
  read_chat: { ...ALL },
  post_message: { admin: true, manager: true, agent: true, accountant: true, viewer: false },
  create_channel: { admin: true, manager: true, agent: false, accountant: false, viewer: false },
  manage_channel: { admin: true, manager: true, agent: false, accountant: false, viewer: false },
  // Deleting a channel removes its messages. That is an admin's job.
  delete_channel: { admin: true, manager: false, agent: false, accountant: false, viewer: false },
  delete_any_message: { admin: true, manager: false, agent: false, accountant: false, viewer: false },
```

- [ ] **Step 4: Add the shared types**

In `lib/company/types.ts`:

```ts
export type CompanyChannelKind = "company" | "landlord"

export interface CompanyChannel {
  id: string
  company_id: string
  slug: string
  name: string
  description: string | null
  kind: CompanyChannelKind
  landlord_id: string | null
  created_by: string | null
  created_by_name: string | null
  is_archived: boolean
  created_at: string
}

export interface CompanyMessage {
  id: string
  company_id: string
  channel_id: string
  author_member_id: string | null
  author_user_id: string | null
  author_name: string
  body: string
  mention_member_ids: string[]
  edited_at: string | null
  deleted_at: string | null
  created_at: string
}
```

And add `"chat_mention"` to the `CompanyNotificationType` union.

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/company/chat.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 6: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json`
Expected: the whole suite passes and the typecheck is clean.

---
### Task 2: The pure logic — mentions, unread, grouping, slugs

**Files:**
- Create: `lib/company/mentions.ts`
- Create: `lib/company/chat.ts`
- Test: `tests/company/chat-mentions.test.ts`
- Modify: `tests/company/chat.test.ts`

**Interfaces:**
- Consumes: `can(role, action)` from `lib/company/permissions.ts`; `dayLabel(iso)`
  from `lib/notifications.ts`; the `CompanyChannel` and `CompanyMessage` types
  from `lib/company/types.ts`.
- Produces:
  - `resolveMentions(body, members, options?): { ids: string[]; names: string[] }`
  - `MentionCandidate { id: string; name: string }`
  - `unreadFor(messages, lastReadAt | null): number`
  - `groupMessagesByDay(messages): Array<{ day: string; messages: CompanyMessage[] }>`
  - `channelSlug(name): string`
  - `canPostMessage(role, channel): boolean`
  - `canManageChannel(role): boolean`
  - `isMentioned(message, memberId): boolean`

This task carries the riskiest logic in the build — a mention that reaches
the wrong person is worse than a mention that reaches nobody — so it is
pure, isolated and tested before anything talks to a database.

- [ ] **Step 1: Write the failing mention tests**

Create `tests/company/chat-mentions.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { resolveMentions } from "@/lib/company/mentions"

const members = [
  { id: "m-1", name: "Ada Kamau" },
  { id: "m-2", name: "Joseph Mutiso" },
  { id: "m-3", name: "Wanjiru Njeri" },
]

describe("resolveMentions", () => {
  it("resolves a first name", () => {
    const out = resolveMentions("Can you check Kilimani Court, @ada?", members)
    expect(out.ids).toEqual(["m-1"])
    expect(out.names).toEqual(["ada"])
  })

  it("resolves a full name written without a space", () => {
    const out = resolveMentions("cc @adakamau", members)
    expect(out.ids).toEqual(["m-1"])
  })

  it("is case insensitive", () => {
    expect(resolveMentions("@ADA", members).ids).toEqual(["m-1"])
  })

  it("mentions nobody when the name is ambiguous", () => {
    const two = [...members, { id: "m-4", name: "Sam Ochieng" }, { id: "m-5", name: "Sam Kibe" }]
    expect(resolveMentions("cc @sam", two).ids).toEqual([])
  })

  it("ignores an email address in the body", () => {
    const out = resolveMentions("mail ada@example.com about it", members)
    expect(out.ids).toEqual([])
  })

  it("finds two mentions in one message", () => {
    const out = resolveMentions("@ada and @joseph please", members)
    expect(out.ids).toEqual(["m-1", "m-2"])
  })

  it("mentions a person once, not twice", () => {
    const out = resolveMentions("@ada @ada", members)
    expect(out.ids).toEqual(["m-1"])
  })

  it("never mentions the author", () => {
    const out = resolveMentions("@ada", members, { excludeId: "m-1" })
    expect(out.ids).toEqual([])
  })

  it("ignores a name nobody matches", () => {
    expect(resolveMentions("cc @nobody", members).ids).toEqual([])
  })

  it("handles an empty body", () => {
    expect(resolveMentions("", members).ids).toEqual([])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/company/chat-mentions.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Write `lib/company/mentions.ts`**

```ts
/**
 * Mention resolution.
 *
 * A mention is typed as `@name` and resolved by the SERVER, never by the
 * client. A client that sent member ids could mention anybody, and a
 * mention produces a notification — it has to be trustworthy.
 *
 * The resolution is deliberately conservative. A name that matches more
 * than one member mentions NOBODY: notifying the wrong Ada about a
 * maintenance problem is worse than not notifying Ada at all.
 */

export interface MentionCandidate {
  id: string
  name: string
}

export interface ResolvedMentions {
  /** The member ids that were mentioned, in the order they appear. */
  ids: string[]
  /** The tokens as they were typed, for highlighting in the client. */
  names: string[]
}

/**
 * A mention token.
 *
 * The `@` must start a word, so the `@` in an email address in the
 * middle of a sentence is not a mention attempt. The token is ONE word:
 * a mention syntax that swallows spaces cannot be parsed reliably, and
 * people type `@ada`, not `@Ada Kamau`.
 */
const TOKEN = /(?<!\S)@([\p{L}\p{N}][\p{L}\p{N}._-]*)/gu

function normalise(value: string): string {
  return value.trim().toLowerCase()
}

/** The member's full name with the spaces removed: `Ada Kamau` -> `adakamau`. */
function fullKey(name: string): string {
  return normalise(name).replace(/\s+/g, "")
}

/** The member's first name: `Ada Kamau` -> `ada`. */
function firstKey(name: string): string {
  return normalise(name).split(/\s+/)[0] ?? ""
}

/**
 * The one member a token names, or null.
 *
 * A full-name match wins, but only when it is unique. Otherwise a
 * first-name match wins, again only when it is unique. Two members at
 * the winning tier means the token is ambiguous, and an ambiguous token
 * mentions nobody.
 */
function resolveOne(token: string, members: MentionCandidate[]): MentionCandidate | null {
  const needle = normalise(token)
  if (!needle) return null

  const full = members.filter((member) => fullKey(member.name) === needle)
  if (full.length === 1) return full[0]
  if (full.length > 1) return null

  const first = members.filter((member) => firstKey(member.name) === needle)
  if (first.length === 1) return first[0]
  return null
}

export function resolveMentions(
  body: string,
  members: MentionCandidate[],
  options: { excludeId?: string | null } = {},
): ResolvedMentions {
  const ids: string[] = []
  const names: string[] = []
  if (!body || !members.length) return { ids, names }

  const seen = new Set<string>()
  for (const match of body.matchAll(TOKEN)) {
    const typed = match[1]
    if (!typed) continue
    const member = resolveOne(typed, members)
    if (!member) continue
    if (options.excludeId && member.id === options.excludeId) continue
    if (seen.has(member.id)) continue
    seen.add(member.id)
    ids.push(member.id)
    names.push(typed)
  }

  return { ids, names }
}
```

- [ ] **Step 4: Run the mention tests to verify they pass**

Run: `npx vitest run tests/company/chat-mentions.test.ts`
Expected: PASS, 10 tests.

- [ ] **Step 5: Write the failing chat-logic tests**

Append to `tests/company/chat.test.ts`:

```ts
import { canPostMessage, channelSlug, groupMessagesByDay, unreadFor } from "@/lib/company/chat"

describe("unreadFor", () => {
  const base = { id: "x", company_id: "c", channel_id: "ch", author_name: "Ada", body: "hi" }

  it("counts nothing when there is no cursor and no messages", () => {
    expect(unreadFor([], null)).toBe(0)
  })

  it("counts every message when there is no cursor", () => {
    const messages = [
      { ...base, id: "1", created_at: "2026-12-01T10:00:00Z", deleted_at: null },
      { ...base, id: "2", created_at: "2026-12-01T11:00:00Z", deleted_at: null },
    ]
    expect(unreadFor(messages as any, null)).toBe(2)
  })

  it("counts only the messages newer than the cursor", () => {
    const messages = [
      { ...base, id: "1", created_at: "2026-12-01T10:00:00Z", deleted_at: null },
      { ...base, id: "2", created_at: "2026-12-01T12:00:00Z", deleted_at: null },
    ]
    expect(unreadFor(messages as any, "2026-12-01T11:00:00Z")).toBe(1)
  })

  it("does not count a deleted message", () => {
    const messages = [
      { ...base, id: "1", created_at: "2026-12-01T10:00:00Z", deleted_at: "2026-12-01T10:30:00Z" },
    ]
    expect(unreadFor(messages as any, null)).toBe(0)
  })
})

describe("canPostMessage", () => {
  it("refuses a viewer", () => {
    expect(canPostMessage("viewer", { is_archived: false })).toBe(false)
  })

  it("refuses an archived channel even for an admin", () => {
    expect(canPostMessage("admin", { is_archived: true })).toBe(false)
  })

  it("lets an agent post in a live channel", () => {
    expect(canPostMessage("agent", { is_archived: false })).toBe(true)
  })
})

describe("channelSlug", () => {
  it("lowercases and dashes a name", () => {
    expect(channelSlug("Kilimani Court")).toBe("kilimani-court")
  })

  it("strips characters that cannot be in a slug", () => {
    expect(channelSlug("Rent & Rates!")).toBe("rent-rates")
  })

  it("falls back to a usable slug for an empty name", () => {
    expect(channelSlug("   ")).toBe("channel")
  })
})

describe("groupMessagesByDay", () => {
  it("puts messages into day buckets, oldest first", () => {
    const messages = [
      { id: "1", created_at: "2026-12-01T10:00:00Z" },
      { id: "2", created_at: "2026-12-01T11:00:00Z" },
      { id: "3", created_at: "2026-12-02T11:00:00Z" },
    ]
    const groups = groupMessagesByDay(messages as any)
    expect(groups).toHaveLength(2)
    expect(groups[0].messages).toHaveLength(2)
    expect(groups[1].messages).toHaveLength(1)
  })
})
```

- [ ] **Step 6: Run the tests to verify they fail**

Run: `npx vitest run tests/company/chat.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 7: Write `lib/company/chat.ts`**

```ts
/**
 * The pure parts of chat.
 *
 * No I/O, no database, no React. Everything here is a decision somebody
 * could argue with, so it is a function somebody can test.
 */
import { can } from "./permissions"
import { dayLabel } from "../notifications"
import type { CompanyMessage, CompanyRole } from "./types"

/**
 * How many messages a member has not read in a channel.
 *
 * Derived from the read cursor, never counted. A counter would have to
 * be kept in step with the messages by every writer, and the day one
 * writer forgot would be a badge that never clears.
 */
export function unreadFor(
  messages: Array<{ created_at: string; deleted_at?: string | null }>,
  lastReadAt: string | null | undefined,
): number {
  const cursor = lastReadAt ? new Date(lastReadAt).getTime() : Number.NEGATIVE_INFINITY
  return messages.filter((message) => {
    if (message.deleted_at) return false
    const at = new Date(message.created_at).getTime()
    return Number.isFinite(at) && at > cursor
  }).length
}

/**
 * Group a conversation into day buckets.
 *
 * The day label is the same one the activity feed uses, so a message
 * and a notification about that message say the same day.
 */
export function groupMessagesByDay(
  messages: CompanyMessage[],
): Array<{ day: string; messages: CompanyMessage[] }> {
  const groups: Array<{ day: string; messages: CompanyMessage[] }> = []
  for (const message of messages) {
    const day = dayLabel(message.created_at)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.messages.push(message)
    else groups.push({ day, messages: [message] })
  }
  return groups
}

/**
 * A slug for a channel name.
 *
 * A channel's slug is its identity in the URL and its uniqueness key
 * inside the company, so it has to be predictable and boring.
 */
export function channelSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "channel"
  )
}

/**
 * May this person post in this channel?
 *
 * An archived channel is a conversation that is finished. Nobody
 * writes into it, not even an admin — reopening it is an explicit act
 * (un-archive), not a side effect of posting.
 */
export function canPostMessage(
  role: CompanyRole,
  channel: { is_archived: boolean },
): boolean {
  if (channel.is_archived) return false
  return can(role, "post_message")
}

/** May this person rename or archive a channel? */
export function canManageChannel(role: CompanyRole): boolean {
  return can(role, "manage_channel")
}

/** Does this message mention this member? */
export function isMentioned(message: CompanyMessage, memberId: string): boolean {
  return Array.isArray(message.mention_member_ids)
    ? message.mention_member_ids.includes(memberId)
    : false
}
```

- [ ] **Step 8: Run the tests to verify they pass**

Run: `npx vitest run tests/company/chat.test.ts tests/company/chat-mentions.test.ts`
Expected: PASS — 4 permission tests, 9 chat tests, 10 mention tests.

- [ ] **Step 9: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json`
Expected: the whole suite passes and the typecheck is clean.

---
### Task 3: The schema patch

**Files:**
- Create: `supabase-setup/28-company-chat.sql`
- Modify: `lib/system.ts`
- Modify: `tests/sql/split-statements.test.ts`

**Interfaces:**
- Consumes: `public.company_role`, `public.is_company_member`,
  `public.is_company_admin` from patch 26; `public.companies`,
  `public.managed_landlords`, `public.team_members`.
- Produces: `company_channels`, `company_messages`, `company_channel_reads`;
  `public.company_member_id(uuid, uuid)`; `public.company_unread_counts(uuid)`;
  a `managed_landlords_channel` trigger.

The patch is never applied from here. It ships as a file, and a human with
database access runs it — the same wall patches 26 and 27 have.

- [ ] **Step 1: Write `supabase-setup/28-company-chat.sql`**

```sql
-- ------------------------------------------------------------
-- 28-company-chat.sql
-- ------------------------------------------------------------
-- Chat: channels, messages, read cursors.
--
-- Depends on 26-company-directory.sql, which creates the
-- company_role / is_company_member / is_company_admin helpers, and
-- on 10-operations-module.sql, which creates managed_landlords.
-- Apply it AFTER both.
--
-- THE SHAPE OF IT
--   company_channels      one conversation. kind 'company' for the
--                         three a workspace starts with, 'landlord'
--                         for the one each landlord gets.
--   company_messages      what was said. company_id is denormalised
--                         onto the row so the RLS check is a single
--                         predicate, the way company_events does it.
--   company_channel_reads one cursor per member per channel. Unread
--                         is DERIVED from the cursor, never counted --
--                         a counter has to be kept in step with the
--                         messages by every writer, and the day one
--                         writer forgets is a badge that never
--                         clears.
--
-- Messages are never deleted outright. `deleted_at` marks a removed
-- message and the row stays: in a property dispute an erasure is
-- worse than a blank.
-- ------------------------------------------------------------

create table if not exists public.company_channels (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  slug text not null,
  name text not null,
  description text,
  kind text not null default 'company'
    check (kind in ('company','landlord')),
  landlord_id uuid references public.managed_landlords(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, slug)
);

create index if not exists company_channels_company_idx
  on public.company_channels (company_id, created_at);

create index if not exists company_channels_landlord_idx
  on public.company_channels (landlord_id)
  where landlord_id is not null;

create table if not exists public.company_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel_id uuid not null references public.company_channels(id) on delete cascade,
  author_member_id uuid references public.team_members(id) on delete set null,
  author_user_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 4000),
  mention_member_ids uuid[] not null default '{}',
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists company_messages_channel_idx
  on public.company_messages (channel_id, created_at desc);

create index if not exists company_messages_company_idx
  on public.company_messages (company_id, created_at desc);

create index if not exists company_messages_mentions_idx
  on public.company_messages using gin (mention_member_ids);

create table if not exists public.company_channel_reads (
  channel_id uuid not null references public.company_channels(id) on delete cascade,
  member_id uuid not null references public.team_members(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (channel_id, member_id)
);

-- ------------------------------------------------------------
-- 1. Helper: the caller's own member row
-- ------------------------------------------------------------
-- A SECURITY DEFINER helper, like the ones patch 26 creates. A
-- policy that reaches into team_members directly would be evaluated
-- under team_members' own policies; this one is not.

create or replace function public.company_member_id(
  p_company_id uuid,
  p_user uuid default auth.uid()
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.id from public.team_members m
  where m.company_id = p_company_id
    and m.user_id = p_user
    and m.status = 'active'
  limit 1;
$$;

revoke execute on function public.company_member_id(uuid, uuid) from public;
revoke execute on function public.company_member_id(uuid, uuid) from anon;
grant execute on function public.company_member_id(uuid, uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- 2. Row level security
-- ------------------------------------------------------------
alter table public.company_channels enable row level security;
alter table public.company_messages enable row level security;
alter table public.company_channel_reads enable row level security;

drop policy if exists "channels_select_member" on public.company_channels;
create policy "channels_select_member" on public.company_channels
  for select using (public.is_company_member(company_id, auth.uid()));

drop policy if exists "channels_insert_admin" on public.company_channels;
create policy "channels_insert_admin" on public.company_channels
  for insert with check (
    public.company_role(company_id, auth.uid()) in ('admin','manager')
  );

drop policy if exists "channels_update_admin" on public.company_channels;
create policy "channels_update_admin" on public.company_channels
  for update using (
    public.company_role(company_id, auth.uid()) in ('admin','manager')
  ) with check (
    public.company_role(company_id, auth.uid()) in ('admin','manager')
  );

drop policy if exists "channels_delete_admin" on public.company_channels;
create policy "channels_delete_admin" on public.company_channels
  for delete using (public.company_role(company_id, auth.uid()) = 'admin');

drop policy if exists "messages_select_member" on public.company_messages;
create policy "messages_select_member" on public.company_messages
  for select using (public.is_company_member(company_id, auth.uid()));

-- Every non-viewer may post. The archived check is the route's job:
-- it needs the channel row, which the policy does not read.
drop policy if exists "messages_insert_poster" on public.company_messages;
create policy "messages_insert_poster" on public.company_messages
  for insert with check (
    public.company_role(company_id, auth.uid())
      in ('admin','manager','agent','accountant')
  );

drop policy if exists "messages_update_author" on public.company_messages;
create policy "messages_update_author" on public.company_messages
  for update using (author_user_id = auth.uid())
  with check (author_user_id = auth.uid());

drop policy if exists "messages_delete_author_or_admin" on public.company_messages;
create policy "messages_delete_author_or_admin" on public.company_messages
  for delete using (
    author_user_id = auth.uid()
    or public.company_role(company_id, auth.uid()) = 'admin'
  );

drop policy if exists "reads_select_own" on public.company_channel_reads;
create policy "reads_select_own" on public.company_channel_reads
  for select using (
    member_id = public.company_member_id(
      (select company_id from public.company_channels where id = channel_id),
      auth.uid()
    )
  );

drop policy if exists "reads_write_own" on public.company_channel_reads;
create policy "reads_write_own" on public.company_channel_reads
  for insert with check (
    member_id = public.company_member_id(
      (select company_id from public.company_channels where id = channel_id),
      auth.uid()
    )
  );

drop policy if exists "reads_update_own" on public.company_channel_reads;
create policy "reads_update_own" on public.company_channel_reads
  for update using (
    member_id = public.company_member_id(
      (select company_id from public.company_channels where id = channel_id),
      auth.uid()
    )
  ) with check (
    member_id = public.company_member_id(
      (select company_id from public.company_channels where id = channel_id),
      auth.uid()
    )
  );

-- ------------------------------------------------------------
-- 3. A landlord gets a channel
-- ------------------------------------------------------------
-- A TRIGGER, not the app. The landlord can arrive through a route, an
-- an import, a backfill -- and the channel has to exist every time.
-- The conversation outlives the landlord: offboarding archives the
-- channel rather than deleting it.

create or replace function public.sync_landlord_channel()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.company_channels
      (company_id, slug, name, kind, landlord_id)
    values
      (new.company_id, 'landlord-' || new.slug, new.name, 'landlord', new.id)
    on conflict (company_id, slug) do nothing;
  elsif tg_op = 'UPDATE' then
    update public.company_channels
       set name = new.name, updated_at = now()
     where landlord_id = new.id;
  elsif tg_op = 'DELETE' then
    update public.company_channels
       set is_archived = true, landlord_id = null, updated_at = now()
     where landlord_id = old.id;
  end if;
  return new;
end;
$$;

drop trigger if exists managed_landlords_channel on public.managed_landlords;
create trigger managed_landlords_channel
  after insert or update of name or delete on public.managed_landlords
  for each row execute function public.sync_landlord_channel();

-- Backfill: the landlords that were already on the register.
insert into public.company_channels
  (company_id, slug, name, kind, landlord_id)
select l.company_id, 'landlord-' || l.slug, l.name, 'landlord', l.id
  from public.managed_landlords l
 where not exists (
   select 1 from public.company_channels c
    where c.company_id = l.company_id and c.landlord_id = l.id
 );

-- ------------------------------------------------------------
-- 4. Unread counts in one round trip
-- ------------------------------------------------------------
-- Counting unread per channel with one query per channel is a round
-- trip per channel on every page load. This returns the whole map.
-- SECURITY DEFINER because it has to look across the member's own
-- cursors; the membership check at the bottom is what makes it safe.

create or replace function public.company_unread_counts(p_company_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_object_agg(c.id::text, counts.n), '{}'::jsonb)
  from public.company_channels c
  join lateral (
    select count(*)::int as n
    from public.company_messages m
    left join public.company_channel_reads r
      on r.channel_id = c.id
     and r.member_id = (
       select id from public.team_members
        where user_id = auth.uid() and company_id = c.company_id
          and status = 'active' limit 1
     )
    where m.channel_id = c.id
      and m.deleted_at is null
      and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
  ) counts on true
  where c.company_id = p_company_id
    and public.is_company_member(p_company_id, auth.uid());
$$;

revoke execute on function public.company_unread_counts(uuid) from public;
revoke execute on function public.company_unread_counts(uuid) from anon;
grant execute on function public.company_unread_counts(uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- 5. Live updates
-- ------------------------------------------------------------
-- Realtime Postgres Changes honours this table's RLS: a row is only
-- sent to a subscriber whose role can read it. The table therefore
-- has to be in the publication, or the subscription is refused.

do $$
begin
  alter publication supabase_realtime add table public.company_messages;
exception when duplicate_object then
  raise notice 'public.company_messages is already in supabase_realtime';
end $$;

-- Make PostgREST pick up the new tables, columns and functions without
-- waiting for its schema cache to expire on its own.
notify pgrst, 'reload schema';
```

- [ ] **Step 2: Register the patch in the log**

In `lib/system.ts`, add one line to `PATCH_LOG` after `p_2026_12_001`:

```ts
  { id: "p_2026_12_002", description: "Company chat: channels, messages, read cursors, landlord channels", sql: "28-company-chat.sql", kind: "schema" },
```

- [ ] **Step 3: Extend the splitter test to cover the new file**

In `tests/sql/split-statements.test.ts`, change the file list:

```ts
    const files = [
      "26-company-directory.sql",
      "27-company-platform.sql",
      "28-company-chat.sql",
    ]
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/sql/split-statements.test.ts`
Expected: PASS. The round-trip proves the new patch splits into
statements that rejoin into the original file — a mis-split would
break the patch halfway with the database in a state no file
describes.

- [ ] **Step 5: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json`
Expected: the whole suite passes and the typecheck is clean.

---
### Task 4: The channel API

**Files:**
- Create: `app/api/company/channels/route.ts`
- Create: `app/api/company/channels/[channelId]/route.ts`
- Test: `tests/company/chat-authz.test.ts`

**Interfaces:**
- Consumes: `requireCompanyMember`, `can(role, action)`, `channelSlug(name)`,
  `CompanyChannel`.
- Produces: `GET /api/company/channels` -> `{ channels, unread }`;
  `POST /api/company/channels` -> `{ channel }` (201);
  `GET /api/company/channels/[channelId]` -> `{ channel, messages, has_more }`;
  `PATCH /api/company/channels/[channelId]` -> `{ channel }`;
  `DELETE /api/company/channels/[channelId]` -> `{ ok }`.

- [ ] **Step 1: Write the failing route tests**

Create `tests/company/chat-authz.test.ts`. It drives the real handlers
against the in-memory client in `tests/company/_fake-supabase.ts`:

```ts
import { describe, expect, it, beforeEach } from "vitest"
import { GET as listChannels, POST as createChannel } from "@/app/api/company/channels/route"
import { createFakeState, createFakeSupabase } from "./_fake-supabase"

function request(url: string, method = "GET") {
  return new Request(url, { method }) as any
}

describe("GET /api/company/channels", () => {
  it("returns only the caller's company channels", async () => {
    const state = createFakeState(
      {
        companies: [
          { id: "co-a", owner_id: "u-1", name: "A", slug: "a" },
          { id: "co-b", owner_id: "u-9", name: "B", slug: "b" },
        ],
        team_members: [
          { id: "m-1", company_id: "co-a", user_id: "u-1", name: "Ada", role: "admin", status: "active" },
        ],
        company_channels: [
          { id: "ch-1", company_id: "co-a", slug: "general", name: "General", kind: "company", is_archived: false },
          { id: "ch-2", company_id: "co-b", slug: "general", name: "General", kind: "company", is_archived: false },
        ],
      },
      { id: "u-1", email: "ada@example.com" },
    )

    const { GET } = await import("@/app/api/company/channels/route")
    const response = await GET(request("http://x/api/company/channels"), {
      supabase: createFakeSupabase(state),
      userId: "u-1",
    } as any)

    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.channels.map((c: any) => c.id)).toEqual(["ch-1"])
  })
})
```

**Note:** if `withAuth` cannot be called directly in a test because it
reads the session cookie, the route test mounts the handler through the
same helper the existing company route tests use — read
`tests/company/authz.test.ts` first and follow the pattern it already
establishes. Do not invent a second way of calling a route.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/company/chat-authz.test.ts`
Expected: FAIL — the route module does not exist.

- [ ] **Step 3: Write `app/api/company/channels/route.ts`**

```ts
import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth, dbError, errorResponse } from "@/lib/api"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { channelSlug } from "@/lib/company/chat"
import type { CompanyChannel } from "@/lib/company/types"

export const runtime = "nodejs"

/**
 * GET  /api/company/channels
 * POST /api/company/channels
 *
 * The channel list, and the creation of one.
 *
 * GET returns the channels AND the unread counts in one response, so
 * the surface renders in a single round trip. The counts come from the
 * company_unread_counts RPC; if that function is missing -- a
 * half-patched database -- the counts are empty and the channels
 * still load. A missing badge is a smaller failure than a missing
 * page.
 */

export const CHANNEL_COLUMNS =
  "id, company_id, slug, name, description, kind, landlord_id, created_by, created_by_name, is_archived, created_at"

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional(),
})

export const GET = withAuth(async (_request, { supabase, userId }) => {
  try {
    const { company, member } = await requireCompanyMember(supabase, userId)

    if (!can(member.role, "read_chat")) {
      return errorResponse("You cannot read chat", 403)
    }

    const { data, error } = await supabase
      .from("company_channels")
      .select(CHANNEL_COLUMNS)
      .eq("company_id", company.id)
      .order("created_at", { ascending: true })

    if (error) return dbError("app/api/company/channels/route.ts", error, 500)

    // An archived channel is finished. Admins and managers can still
    // open it; everybody else sees it gone.
    const channels = ((data as CompanyChannel[]) ?? []).filter(
      (channel) => !channel.is_archived || can(member.role, "manage_channel"),
    )

    let unread: Record<string, number> = {}
    try {
      const { data: counts, error: countError } = await supabase.rpc(
        "company_unread_counts",
        { p_company_id: company.id },
      )
      if (!countError && counts) unread = (counts as Record<string, number>) ?? {}
    } catch {
      // The counts are a nicety. The channel list is not.
    }

    return NextResponse.json({ channels, unread })
  } catch (e) {
    if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
    return dbError("app/api/company/channels/route.ts", e, 500)
  }
})

export const POST = withAuth(async (request, { supabase, userId }) => {
  try {
    const { company, member } = await requireCompanyMember(supabase, userId)

    if (!can(member.role, "create_channel")) {
      return errorResponse("You cannot create channels", 403)
    }

    const parsed = CreateSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 },
      )
    }

    const slug = await uniqueChannelSlug(
      supabase,
      company.id,
      channelSlug(parsed.data.name),
    )

    const { data: channel, error } = await supabase
      .from("company_channels")
      .insert({
        company_id: company.id,
        slug,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        kind: "company",
        created_by: userId,
        created_by_name: member.name,
      })
      .select(CHANNEL_COLUMNS)
      .single()

    if (error) return dbError("app/api/company/channels/route.ts", error, 500)

    return NextResponse.json({ channel }, { status: 201 })
  } catch (e) {
    if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
    return dbError("app/api/company/channels/route.ts", e, 500)
  }
})

/**
 * A slug that is free inside this company.
 *
 * The suffix is short and boring. A person is never going to read a
 * channel slug.
 */
async function uniqueChannelSlug(supabase: any, companyId: string, base: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`
    const { data } = await supabase
      .from("company_channels")
      .select("id")
      .eq("company_id", companyId)
      .eq("slug", candidate)
      .maybeSingle()
    if (!data) return candidate
  }
  return `${base}-${Date.now().toString(36)}`
}
```

- [ ] **Step 4: Write `app/api/company/channels/[channelId]/route.ts`**

```ts
import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth, dbError, errorResponse } from "@/lib/api"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { CHANNEL_COLUMNS } from "@/app/api/company/channels/route"
import type { CompanyChannel, CompanyMessage } from "@/lib/company/types"

export const runtime = "nodejs"

export const MESSAGE_COLUMNS =
  "id, company_id, channel_id, author_member_id, author_user_id, author_name, body, mention_member_ids, edited_at, deleted_at, created_at"

const PatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(240).nullable().optional(),
  is_archived: z.boolean().optional(),
})

/**
 * GET    /api/company/channels/[channelId]
 * PATCH  /api/company/channels/[channelId]
 * DELETE /api/company/channels/[channelId]
 *
 * One channel, its newest page of messages, and the two ways a
 * channel is changed.
 *
 * The page is newest-first and paged backwards with `before`, which
 * is how a chat is read: the bottom of the screen is the present.
 */

export const GET = withAuth(async (request, { supabase, userId }, { channelId }: { channelId: string }) => {
  try {
    const { company, member } = await requireCompanyMember(supabase, userId)

    if (!can(member.role, "read_chat")) {
      return errorResponse("You cannot read chat", 403)
    }

    const channel = await loadChannel(supabase, company.id, channelId)
    if (!channel) return errorResponse("Channel not found", 404)

    const url = new URL(request.url)
    const before = url.searchParams.get("before")
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100)

    let query = supabase
      .from("company_messages")
      .select(MESSAGE_COLUMNS)
      .eq("channel_id", channel.id)
      .order("created_at", { ascending: false })
      .limit(limit + 1)

    if (before) query = query.lt("created_at", before)

    const { data, error } = await query

    if (error) return dbError("app/api/company/channels/[channelId]/route.ts", error, 500)

    const rows = (data as CompanyMessage[]) ?? []
    const hasMore = rows.length > limit
    const page = (hasMore ? rows.slice(0, limit) : rows).reverse()

    return NextResponse.json({ channel, messages: page, has_more: hasMore })
  } catch (e) {
    if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
    return dbError("app/api/company/channels/[channelId]/route.ts", e, 500)
  }
})

export const PATCH = withAuth(async (request, { supabase, userId }, { channelId }: { channelId: string }) => {
  try {
    const { company, member } = await requireCompanyMember(supabase, userId)

    if (!can(member.role, "manage_channel")) {
      return errorResponse("You cannot change this channel", 403)
    }

    const channel = await loadChannel(supabase, company.id, channelId)
    if (!channel) return errorResponse("Channel not found", 404)

    const parsed = PatchSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 },
      )
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (parsed.data.name !== undefined) patch.name = parsed.data.name
    if (parsed.data.description !== undefined) patch.description = parsed.data.description
    if (parsed.data.is_archived !== undefined) patch.is_archived = parsed.data.is_archived

    const { data: updated, error } = await supabase
      .from("company_channels")
      .update(patch)
      .eq("id", channel.id)
      .eq("company_id", company.id)
      .select(CHANNEL_COLUMNS)
      .single()

    if (error) return dbError("app/api/company/channels/[channelId]/route.ts", error, 500)

    return NextResponse.json({ channel: updated })
  } catch (e) {
    if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
    return dbError("app/api/company/channels/[channelId]/route.ts", e, 500)
  }
})

export const DELETE = withAuth(async (_request, { supabase, userId }, { channelId }: { channelId: string }) => {
  try {
    const { company, member } = await requireCompanyMember(supabase, userId)

    if (!can(member.role, "delete_channel")) {
      return errorResponse("You cannot delete a channel", 403)
    }

    const channel = await loadChannel(supabase, company.id, channelId)
    if (!channel) return errorResponse("Channel not found", 404)

    const { error } = await supabase
      .from("company_channels")
      .delete()
      .eq("id", channel.id)
      .eq("company_id", company.id)

    if (error) return dbError("app/api/company/channels/[channelId]/route.ts", error, 500)

    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
    return dbError("app/api/company/channels/[channelId]/route.ts", e, 500)
  }
})

/**
 * A channel of this company, or null.
 *
 * The company filter is not optional. A channel id from another
 * company must be a 404, not a 403 -- a 403 confirms that the id
 * exists.
 */
export async function loadChannel(
  supabase: any,
  companyId: string,
  channelId: string,
): Promise<CompanyChannel | null> {
  const { data } = await supabase
    .from("company_channels")
    .select(CHANNEL_COLUMNS)
    .eq("id", channelId)
    .eq("company_id", companyId)
    .maybeSingle()
  return (data as CompanyChannel) ?? null
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run tests/company/chat-authz.test.ts`
Expected: PASS — the isolation test shows company B's channel is not in
company A's list.

- [ ] **Step 6: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json && npm run build`
Expected: all three pass.

---
### Task 5: The message API — post, edit, delete, and the read cursor

**Files:**
- Create: `app/api/company/channels/[channelId]/messages/route.ts`
- Create: `app/api/company/channels/[channelId]/messages/[messageId]/route.ts`
- Create: `app/api/company/channels/[channelId]/read/route.ts`
- Test: `tests/company/chat-authz.test.ts`

**Interfaces:**
- Consumes: `resolveMentions(body, members, { excludeId })` from
  `lib/company/mentions.ts`; `canPostMessage(role, channel)` and
  `canManageChannel(role)` from `lib/company/chat.ts`; `notifyMany` from
  `lib/company/notify.ts`; `loadChannel` and `MESSAGE_COLUMNS` from
  `app/api/company/channels/[channelId]/route.ts`.
- Produces: `POST /api/company/channels/[channelId]/messages` -> `{ message }` (201);
  `PATCH /api/company/channels/[channelId]/messages/[messageId]` -> `{ message }`;
  `DELETE .../[messageId]` -> `{ ok }`;
  `POST /api/company/channels/[channelId]/read` -> `{ ok, last_read_at }`.

- [ ] **Step 1: Write the failing route tests**

Append to `tests/company/chat-authz.test.ts`:

```ts
describe("POST /api/company/channels/[channelId]/messages", () => {
  it("refuses a viewer", async () => {
    // state: a viewer member, one channel
    // expect 403 and no message written
  })

  it("refuses a message in another company channel", async () => {
    // expect 404
  })

  it("writes one notification for a mention, and none for the author", async () => {
    // post the body "@ada look at this" as Ada
    // expect exactly one notification row, for the other member
  })
})

describe("POST /api/company/channels/[channelId]/read", () => {
  it("moves the cursor for the caller only", async () => {
    // expect one company_channel_reads row with the caller's member id
  })
})
```

Write the assertions in full — the point of these tests is that a
mention reaches exactly one person, and that a viewer cannot write.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/company/chat-authz.test.ts`
Expected: FAIL — the route modules do not exist.

- [ ] **Step 3: Write `app/api/company/channels/[channelId]/messages/route.ts`**

```ts
import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth, dbError, errorResponse } from "@/lib/api"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { canPostMessage } from "@/lib/company/chat"
import { resolveMentions } from "@/lib/company/mentions"
import { notifyMany } from "@/lib/company/notify"
import { loadChannel, MESSAGE_COLUMNS } from "@/app/api/company/channels/[channelId]/route"

export const runtime = "nodejs"

const MessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
})

/**
 * POST /api/company/channels/[channelId]/messages
 *
 * Write a message.
 *
 * Mentions are resolved HERE, by the server. The client sends only the
 * body: a client that sent member ids could mention anybody, and a
 * mention produces a notification, so it has to be trustworthy.
 *
 * The notification is fire-and-forget. A failed mention must never
 * lose the message.
 */
export const POST = withAuth(
  async (request, { supabase, userId }, { channelId }: { channelId: string }) => {
    try {
      const { company, member } = await requireCompanyMember(supabase, userId)

      if (!can(member.role, "read_chat")) {
        return errorResponse("You cannot read chat", 403)
      }

      const channel = await loadChannel(supabase, company.id, channelId)
      if (!channel) return errorResponse("Channel not found", 404)

      if (!canPostMessage(member.role, channel)) {
        return errorResponse("You cannot post in this channel", 403)
      }

      const parsed = MessageSchema.safeParse(await request.json().catch(() => null))
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid input" },
          { status: 400 },
        )
      }

      const { data: teammateRows } = await supabase
        .from("team_members")
        .select("id, name, user_id")
        .eq("company_id", company.id)
        .eq("status", "active")

      const teammates = (teammateRows as any[]) ?? []
      const mentions = resolveMentions(
        parsed.data.body,
        teammates.map((row) => ({ id: String(row.id), name: String(row.name) })),
        { excludeId: member.id },
      )

      const { data: message, error } = await supabase
        .from("company_messages")
        .insert({
          company_id: company.id,
          channel_id: channel.id,
          author_member_id: member.id,
          author_user_id: userId,
          author_name: member.name,
          body: parsed.data.body,
          mention_member_ids: mentions.ids,
        })
        .select(MESSAGE_COLUMNS)
        .single()

      if (error) return dbError("app/api/company/channels/[channelId]/messages/route.ts", error, 500)

      await notifyMentions(supabase, {
        company,
        member,
        channel,
        message,
        mentions,
        teammates,
        body: parsed.data.body,
      })

      return NextResponse.json({ message }, { status: 201 })
    } catch (e) {
      if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
      return dbError("app/api/company/channels/[channelId]/messages/route.ts", e, 500)
    }
  },
)

/**
 * Tell the people who were mentioned.
 *
 * One notification per mentioned member, none for the author. A member
 * whose account has no user id cannot receive a notification and is
 * skipped rather than being given a broken one.
 */
async function notifyMentions(
  supabase: any,
  context: {
    company: { id: string; name: string }
    member: { name: string }
    channel: { id: string; name: string }
    message: { id: string }
    mentions: { ids: string[] }
    teammates: any[]
    body: string
  },
) {
  if (!context.mentions.ids.length) return

  const recipients = context.teammates
    .filter((row) => context.mentions.ids.includes(String(row.id)))
    .map((row) => ({ userId: row.user_id as string | null }))
    .filter((row): row is { userId: string } => Boolean(row.userId))

  if (!recipients.length) return

  await notifyMany(supabase, recipients, {
    companyId: context.company.id,
    type: "chat_mention",
    title: `${context.member.name} mentioned you in ${context.channel.name}`,
    message: excerpt(context.body),
    severity: "info",
    link: `/dashboard/company/chat?channel=${context.channel.id}`,
    payload: {
      channel_id: context.channel.id,
      message_id: context.message.id,
    },
  })
}

/** The first line of a message, for the notification body. */
function excerpt(body: string): string {
  const first = body.split("\n")[0].trim()
  return first.length > 140 ? `${first.slice(0, 140)}…` : first
}
```
- [ ] **Step 4: Write the message edit and delete route**

```ts
// app/api/company/channels/[channelId]/messages/[messageId]/route.ts
import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth, dbError, errorResponse } from "@/lib/api"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { loadChannel, MESSAGE_COLUMNS } from "@/app/api/company/channels/[channelId]/route"

export const runtime = "nodejs"

const EditSchema = z.object({
  body: z.string().trim().min(1).max(4000),
})

/**
 * PATCH  /api/company/channels/[channelId]/messages/[messageId]
 * DELETE /api/company/channels/[channelId]/messages/[messageId]
 *
 * Editing your own message, and removing one.
 *
 * A delete is a SOFT delete: the row stays with deleted_at set, and
 * the conversation shows "message removed". In a property dispute an
 * erasure is worse than a blank.
 *
 * Editing does NOT re-resolve mentions. A mention is a moment, not a
 * standing invitation — if Ada edited a message to add "@joseph",
 * Joseph would get a notification for a message that never said his
 * name. The edit is the author's text; the mention stands as it was.
 */

export const PATCH = withAuth(
  async (request, { supabase, userId }, { channelId, messageId }: { channelId: string; messageId: string }) => {
    try {
      const { company } = await requireCompanyMember(supabase, userId)

      const channel = await loadChannel(supabase, company.id, channelId)
      if (!channel) return errorResponse("Channel not found", 404)

      const { data: existing } = await supabase
        .from("company_messages")
        .select("id, author_user_id, deleted_at")
        .eq("id", messageId)
        .eq("channel_id", channel.id)
        .eq("company_id", company.id)
        .maybeSingle()

      if (!existing) return errorResponse("Message not found", 404)
      if (existing.deleted_at) return errorResponse("That message was removed", 409)
      if (existing.author_user_id !== userId) {
        return errorResponse("You can only edit your own messages", 403)
      }

      const parsed = EditSchema.safeParse(await request.json().catch(() => null))
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid input" },
          { status: 400 },
        )
      }

      const { data: message, error } = await supabase
        .from("company_messages")
        .update({
          body: parsed.data.body,
          edited_at: new Date().toISOString(),
        })
        .eq("id", messageId)
        .eq("company_id", company.id)
        .select(MESSAGE_COLUMNS)
        .single()

      if (error) return dbError("app/api/company/channels/[channelId]/messages/[messageId]/route.ts", error, 500)

      return NextResponse.json({ message })
    } catch (e) {
      if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
      return dbError("app/api/company/channels/[channelId]/messages/[messageId]/route.ts", e, 500)
    }
  },
)

export const DELETE = withAuth(
  async (_request, { supabase, userId }, { channelId, messageId }: { channelId: string; messageId: string }) => {
    try {
      const { company, member } = await requireCompanyMember(supabase, userId)

      const channel = await loadChannel(supabase, company.id, channelId)
      if (!channel) return errorResponse("Channel not found", 404)

      const { data: existing } = await supabase
        .from("company_messages")
        .select("id, author_user_id, deleted_at")
        .eq("id", messageId)
        .eq("channel_id", channel.id)
        .eq("company_id", company.id)
        .maybeSingle()

      if (!existing) return errorResponse("Message not found", 404)

      const isAuthor = existing.author_user_id === userId
      const isAdmin = can(member.role, "delete_any_message")
      if (!isAuthor && !isAdmin) {
        return errorResponse("You cannot remove that message", 403)
      }

      const { error } = await supabase
        .from("company_messages")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", messageId)
        .eq("company_id", company.id)

      if (error) return dbError("app/api/company/channels/[channelId]/messages/[messageId]/route.ts", error, 500)

      return NextResponse.json({ ok: true })
    } catch (e) {
      if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
      return dbError("app/api/company/channels/[channelId]/messages/[messageId]/route.ts", e, 500)
    }
  },
)
```

- [ ] **Step 5: Write the read-cursor route**

```ts
// app/api/company/channels/[channelId]/read/route.ts
import { NextResponse } from "next/server"
import { withAuth, dbError, errorResponse } from "@/lib/api"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { loadChannel } from "@/app/api/company/channels/[channelId]/route"

export const runtime = "nodejs"

/**
 * POST /api/company/channels/[channelId]/read
 *
 * Move the caller's read cursor to now.
 *
 * Unread is derived from this cursor, so moving it IS the whole of
 * "marking as read". There is no counter to clear and nothing to keep
 * in step with the messages.
 */
export const POST = withAuth(
  async (_request, { supabase, userId }, { channelId }: { channelId: string }) => {
    try {
      const { company, member } = await requireCompanyMember(supabase, userId)

      if (!can(member.role, "read_chat")) {
        return errorResponse("You cannot read chat", 403)
      }

      const channel = await loadChannel(supabase, company.id, channelId)
      if (!channel) return errorResponse("Channel not found", 404)

      // The owner is not always a team_members row, so there may be
      // no cursor to move. That is not an error: there is nothing to
      // mark.
      if (!member.id || member.id.startsWith("owner:")) {
        return NextResponse.json({ ok: true, last_read_at: new Date().toISOString() })
      }

      const lastReadAt = new Date().toISOString()
      const { error } = await supabase
        .from("company_channel_reads")
        .upsert(
          { channel_id: channel.id, member_id: member.id, last_read_at: lastReadAt },
          { onConflict: "channel_id,member_id" },
        )

      if (error) return dbError("app/api/company/channels/[channelId]/read/route.ts", error, 500)

      return NextResponse.json({ ok: true, last_read_at: lastReadAt })
    } catch (e) {
      if (e instanceof CompanyAuthError) return errorResponse(e.message, e.status)
      return dbError("app/api/company/channels/[channelId]/read/route.ts", e, 500)
    }
  },
)
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npx vitest run tests/company/chat-authz.test.ts`
Expected: PASS.

- [ ] **Step 7: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json && npm run build`
Expected: all three pass.

---
### Task 6: The surface

**Files:**
- Create: `app/dashboard/company/chat/page.tsx`
- Create: `components/company/chat-surface.tsx`
- Create: `components/company/channel-list.tsx`
- Create: `components/company/message-list.tsx`
- Create: `components/company/message-composer.tsx`

**Interfaces:**
- Consumes: `GET /api/company/channels`, `GET /api/company/channels/[id]`,
  `POST /api/company/channels/[id]/messages`,
  `POST /api/company/channels/[id]/read`; `groupMessagesByDay`,
  `isMentioned`, `canPostMessage` from `lib/company/chat.ts`; the `CompanyChannel`
  and `CompanyMessage` types.
- Produces: the route `/dashboard/company/chat`.

This is the first task with no automated test — it is a surface. It is
verified by BUILDING it and by MEASURING it in a browser, which is what
the rest of the workspace was verified with.

- [ ] **Step 1: Write the server page**

```tsx
// app/dashboard/company/chat/page.tsx
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CompanyAuthError, requireCompanyMember } from "@/lib/company/auth"
import { can } from "@/lib/company/permissions"
import { detectCompanySchema } from "@/lib/company/schema"
import { CompanyBand } from "@/components/company/company-band"
import { CompanyNav } from "@/components/company/company-nav"
import { SchemaNotice } from "@/components/company/schema-notice"
import { Panel } from "@/components/dashboard/panel"
import { ChatSurface } from "@/components/company/chat-surface"
import { NotificationBell } from "@/components/company/notification-bell"

export const metadata: Metadata = {
  title: "Chat — Bower",
  description: "Where the team talks about the portfolio.",
}

export default async function ChatPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const schema = await detectCompanySchema(supabase, { requireAllocation: true })

  if (!schema.installed) {
    return (
      <div className="space-y-5">
        <CompanyBand companyName="Company" members={[]} departmentCount={0} />
        <CompanyNav />
        <SchemaNotice status={schema} />
      </div>
    )
  }

  let company: Awaited<ReturnType<typeof requireCompanyMember>>["company"] | null = null
  let viewer: Awaited<ReturnType<typeof requireCompanyMember>>["member"] | null = null

  try {
    const context = await requireCompanyMember(supabase, user.id)
    company = context.company
    viewer = context.member
  } catch (e) {
    if (!(e instanceof CompanyAuthError)) {
      console.error("[company/chat] could not resolve the workspace", e)
    }
  }

  if (!company || !viewer) {
    return (
      <div className="space-y-5">
        <CompanyBand companyName="Company" members={[]} departmentCount={0} />
        <CompanyNav />
        <Panel title="Chat">
          <p className="text-[13px] leading-6 text-muted-foreground">
            There is no workspace to chat in yet. Open People to set one up.
          </p>
        </Panel>
      </div>
    )
  }

  const { data: bandMembers } = await supabase
    .from("team_members")
    .select("id, company_id, user_id, name, email, role, avatar_url, department, job_title, phone, status, last_seen_at, invited_at, accepted_at")
    .eq("company_id", company.id)
    .eq("status", "active")

  return (
    <div className="space-y-5">
      <CompanyBand
        companyName={company.name}
        description="Where the team talks about the portfolio."
        members={(bandMembers as any[]) ?? []}
        departmentCount={new Set((bandMembers ?? []).map((m: any) => m.department).filter(Boolean)).size}
        viewerMember={viewer}
      >
        <NotificationBell companyId={company.id} userId={user.id} />
      </CompanyBand>

      <CompanyNav />

      <ChatSurface
        companyId={company.id}
        viewer={{
          id: viewer.id,
          name: viewer.name,
          role: viewer.role,
        }}
        members={((bandMembers as any[]) ?? []).map((row) => ({
          id: String(row.id),
          name: String(row.name),
        }))}
        canPost={can(viewer.role, "post_message")}
        canManage={can(viewer.role, "manage_channel")}
      />
    </div>
  )
}
```

- [ ] **Step 2: Write `components/company/chat-surface.tsx`**

The surface owns the state: the channel list, the open channel, the
messages, and the live subscription. The subscription is one
`postgres_changes` listener on `company_messages` filtered by company,
so a message in ANY channel refreshes the badges, not just the open one.

```tsx
"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { ChannelList } from "./channel-list"
import { MessageList } from "./message-list"
import { MessageComposer } from "./message-composer"
import { Panel } from "@/components/dashboard/panel"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import { MessagesSquare } from "lucide-react"
import type { CompanyChannel, CompanyMessage } from "@/lib/company/types"

export interface ChatMember {
  id: string
  name: string
}

export interface ChatViewer {
  id: string
  name: string
  role: string
}

export function ChatSurface({
  companyId,
  viewer,
  members,
  canPost,
  canManage,
}: {
  companyId: string
  viewer: ChatViewer
  members: ChatMember[]
  canPost: boolean
  canManage: boolean
}) {
  const [channels, setChannels] = useState<CompanyChannel[]>([])
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const [messages, setMessages] = useState<CompanyMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(true)
  const [mobileView, setMobileView] = useState<"list" | "conversation">("list")

  const loadChannels = useCallback(async () => {
    try {
      const response = await fetch("/api/company/channels")
      if (!response.ok) return
      const data = await response.json()
      setChannels(data.channels ?? [])
      setUnread(data.unread ?? {})
    } catch {
      // The list is the surface. If it cannot load, say so quietly and
      // leave the empty state to explain.
    }
  }, [])

  const loadMessages = useCallback(async (channelId: string) => {
    try {
      const response = await fetch(`/api/company/channels/${channelId}`)
      if (!response.ok) return
      const data = await response.json()
      setMessages(data.messages ?? [])
    } catch {
      // Leave the messages as they are.
    }
  }, [])

  // Live updates. A message that arrives while you are looking at
  // another channel still has to move the badge, so the listener is
  // on the whole company rather than the open channel.
  useEffect(() => {
    if (!companyId) return

    try {
      const supabase = createClient()
      const channel = supabase
        .channel(`company-chat-${companyId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "company_messages",
            filter: `company_id=eq.${companyId}`,
          },
          (payload: any) => {
            const message = payload.new as CompanyMessage
            if (!message) return
            setMessages((prev) =>
              prev.some((m) => m.id === message.id)
                ? prev
                : [...prev, message],
            )
            if (message.channel_id !== openId) {
              setUnread((prev) => ({
                ...prev,
                [message.channel_id]: (prev[message.channel_id] ?? 0) + 1,
              }))
            }
          },
        )
        .subscribe((status: string) => {
          if (status === "SUBSCRIBED") setLive(true)
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLive(false)
        })

      return () => {
        void supabase.removeChannel(channel)
      }
    } catch {
      setLive(false)
      return
    }
  }, [companyId, openId])

  // Opening a channel marks it read.
  useEffect(() => {
    if (!openId) return
    void loadMessages(openId)
    setUnread((prev) => ({ ...prev, [openId]: 0 }))
    void fetch(`/api/company/channels/${openId}/read`, { method: "POST" })
  }, [openId, loadMessages])

  useEffect(() => {
    void loadChannels().finally(() => setLoading(false))
  }, [loadChannels])

  const open = useMemo(
    () => channels.find((channel) => channel.id === openId) ?? null,
    [channels, openId],
  )

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <div
        className={cn(
          "min-w-0",
          mobileView === "conversation" && "hidden lg:block",
        )}
      >
        <ChannelList
          channels={channels}
          unread={unread}
          openId={openId}
          loading={loading}
          canManage={canManage}
          onOpen={(id) => {
            setOpenId(id)
            setMobileView("conversation")
          }}
        />
      </div>

      <div
        className={cn(
          "min-w-0",
          mobileView === "list" && "hidden lg:block",
        )}
      >
        {open ? (
          <div className="flex h-[70vh] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card">
            <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3">
              <button
                type="button"
                onClick={() => setMobileView("list")}
                className="rounded-lg px-2 py-1 text-[12.5px] text-muted-foreground lg:hidden"
              >
                ← Channels
              </button>
              <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-foreground">
                {open.name}
              </h2>
              {!live ? (
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  live updates off
                </span>
              ) : null}
            </div>
            <MessageList
              messages={messages}
              viewerId={viewer.id}
              onDeleted={(id) =>
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === id
                      ? { ...m, deleted_at: new Date().toISOString() }
                      : m,
                  ),
                )
              }
            />
            <MessageComposer
              channelId={open.id}
              members={members}
              canPost={canPost}
              onSent={(message) => setMessages((prev) => [...prev, message])}
            />
          </div>
        ) : (
          <Panel title="Chat">
            <EmptyBlock
              icon={MessagesSquare}
              title="Pick a channel"
              description="Conversations appear in the list on the left."
            />
          </Panel>
        )}
      </div>
    </div>
  )
}
```

Two things in there are load-bearing:

- The grid track is `minmax(0,260px) minmax(0,1fr)`. A bare `1fr`
  grows past its container when a channel name is long, and the whole
  page starts scrolling sideways.
- The subscription depends on `openId` so that the badge branch reads
  the current channel. It is torn down and rebuilt on a channel
  change, which is acceptable at this scale — a chat has one open
  conversation.

- [ ] **Step 3: Write `components/company/channel-list.tsx`**

```tsx
"use client"

import { Hash, Lock, Archive } from "lucide-react"
import { cn } from "@/lib/utils"
import { Panel } from "@/components/dashboard/panel"
import { EmptyBlock } from "@/components/dashboard/empty-block"
import type { CompanyChannel } from "@/lib/company/types"

export function ChannelList({
  channels,
  unread,
  openId,
  loading,
  canManage,
  onOpen,
}: {
  channels: CompanyChannel[]
  unread: Record<string, number>
  openId: string | null
  loading: boolean
  canManage: boolean
  onOpen: (id: string) => void
}) {
  return (
    <Panel title="Channels" bodyClassName="p-0">
      {loading ? (
        <div className="space-y-px p-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-9 animate-pulse rounded-lg bg-muted/60" />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <EmptyBlock
          icon={Hash}
          title="No channels yet"
          description="A channel appears here for every landlord on the register."
        />
      ) : (
        <ul className="divide-y divide-border/60">
          {channels.map((channel) => {
            const count = unread[channel.id] ?? 0
            const active = channel.id === openId
            return (
              <li key={channel.id}>
                <button
                  type="button"
                  onClick={() => onOpen(channel.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors duration-150",
                    "hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none",
                    active && "bg-secondary/50",
                  )}
                >
                  {channel.is_archived ? (
                    <Archive className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
                  ) : channel.kind === "landlord" ? (
                    <Lock className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
                  ) : (
                    <Hash className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
                  )}
                  <span className={cn("min-w-0 flex-1 truncate text-[13px]", active ? "font-semibold text-foreground" : "text-foreground")}>
                    {channel.name}
                  </span>
                  {count > 0 ? (
                    <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[10.5px] font-semibold tabular text-primary-foreground">
                      {count > 99 ? "99+" : count}
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
```

- [ ] **Step 4: Write `components/company/message-list.tsx`**

```tsx
"use client"

import { Fragment } from "react"
import { cn } from "@/lib/utils"
import { groupMessagesByDay, isMentioned } from "@/lib/company/chat"
import { relativeTime } from "@/lib/notifications"
import { avatarTint, initials } from "./tokens"
import type { CompanyMessage } from "@/lib/company/types"

export function MessageList({
  messages,
  viewerId,
  onDeleted,
}: {
  messages: CompanyMessage[]
  viewerId: string
  onDeleted: (id: string) => void
}) {
  const groups = groupMessagesByDay(messages)

  if (groups.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <p className="text-[13px] text-muted-foreground">
          Nothing has been said here yet.
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      {groups.map((group) => (
        <Fragment key={group.day}>
          <div className="sticky top-0 z-10 bg-card/90 py-1.5 backdrop-blur-sm">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {group.day}
            </p>
          </div>
          <ul className="space-y-1">
            {group.messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "flex gap-2.5 rounded-lg px-2 py-1.5 transition-colors duration-150",
                  isMentioned(message, viewerId) && "bg-primary/[0.07]",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                    avatarTint(message.author_user_id ?? message.author_name),
                  )}
                >
                  {initials(message.author_name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[12.5px] font-semibold text-foreground">
                      {message.author_name}
                    </span>
                    <span className="text-[11px] tabular text-muted-foreground">
                      {relativeTime(message.created_at)}
                    </span>
                    {message.edited_at ? (
                      <span className="text-[10.5px] text-muted-foreground">edited</span>
                    ) : null}
                  </p>
                  {message.deleted_at ? (
                    <p className="mt-0.5 text-[12.5px] italic text-muted-foreground">
                      message removed
                    </p>
                  ) : (
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-6 text-foreground">
                      {message.body}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
    </div>
  )
}
```

- [ ] **Step 5: Write `components/company/message-composer.tsx`**

```tsx
"use client"

import { useMemo, useRef, useState } from "react"
import { Send } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { CompanyMessage } from "@/lib/company/types"

export function MessageComposer({
  channelId,
  members,
  canPost,
  onSent,
}: {
  channelId: string
  members: Array<{ id: string; name: string }>
  canPost: boolean
  onSent: (message: CompanyMessage) => void
}) {
  const [body, setBody] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  // The @ list. The members are the company's; the token is whatever
  // was typed after the @.
  const suggestions = useMemo(() => {
    const match = /@([\p{L}\p{N}._-]*)$/u.exec(body)
    if (!match) return []
    const typed = match[1].toLowerCase()
    if (!typed) return members.slice(0, 6)
    return members
      .filter((member) => member.name.toLowerCase().includes(typed))
      .slice(0, 6)
  }, [body, members])

  function insertMention(name: string) {
    const match = /@[\p{L}\p{N}._-]*$/u.exec(body)
    if (!match) return
    const next = body.slice(0, match.index) + `@${name} `
    setBody(next)
    textareaRef.current?.focus()
  }

  async function send() {
    const text = body.trim()
    if (!text || sending) return
    setSending(true)
    setError(null)
    try {
      const response = await fetch(`/api/company/channels/${channelId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error ?? "The message could not be sent")
      }
      const data = await response.json()
      setBody("")
      onSent(data.message)
    } catch (e) {
      // The message stays in the composer. A failed send must not lose
      // what somebody typed.
      setError(e instanceof Error ? e.message : "The message could not be sent")
    } finally {
      setSending(false)
    }
  }

  if (!canPost) {
    return (
      <div className="border-t border-border/70 px-4 py-3">
        <p className="text-[12px] text-muted-foreground">
          You have read access to this channel.
        </p>
      </div>
    )
  }

  return (
    <div className="border-t border-border/70 px-3 py-3">
      {suggestions.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {suggestions.map((member) => (
            <li key={member.id}>
              <button
                type="button"
                onClick={() => insertMention(member.name)}
                className="rounded-full bg-muted px-2.5 py-1 text-[11.5px] text-foreground transition-colors hover:bg-secondary"
              >
                @{member.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              void send()
            }
          }}
          placeholder="Write a message"
          rows={1}
          className="min-h-[38px] flex-1 resize-none rounded-xl border border-border/80 bg-background px-3 py-2 text-[13px] leading-5 text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary/60"
        />
        <Button
          type="button"
          size="icon"
          onClick={() => void send()}
          disabled={sending || !body.trim()}
          aria-label="Send message"
        >
          <Send className="size-4" strokeWidth={2} />
        </Button>
      </div>

      {error ? (
        <p className="mt-2 text-[11.5px] text-destructive">{error}</p>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 6: Build it**

Run: `npm run build`
Expected: exit 0. A `"use client"` component with no client features is
rejected by `scripts/check-use-client.js`, so the build is also a
check that the surface really is interactive.

- [ ] **Step 7: Measure it in a browser**

Start the app and check, at 1440px and at 390px:

- the channel list and the conversation are side by side on a desktop
  and one at a time on a phone;
- `document.documentElement.scrollWidth === clientWidth` — no sideways
  scrolling;
- the composer is reachable and the message list scrolls inside the
  panel, not the page;
- a message row is a row: avatar, name, time, body.

Use the fixture approach the rest of the workspace used: intercept
`/api/company/channels` and the message route with Playwright and
drive the surface with fixed data. Do not ship the harness — it is a
measurement, not a feature.

- [ ] **Step 8: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json && npm run build`
Expected: all three pass.

---
### Task 7: The wiring, and the record

**Files:**
- Modify: `lib/company/notify.ts`
- Modify: `lib/notifications.ts`
- Modify: `app/api/company/workspace/route.ts`
- Modify: `components/company/company-nav.tsx`
- Modify: `DECISIONS.md`
- Modify: `BLOCKED.md`
- Modify: `docs/company-workspace.md`

**Interfaces:**
- Consumes: the routes and surface from Tasks 4-6.
- Produces: the Chat tab in the company rail; the three company channels
  on workspace creation; a mention notification that renders as
  actor + action + object in the bell.

- [ ] **Step 1: Let a notification name its actor**

A mention has to read as "Ada mentioned you in Kilimani Court" with Ada
in the actor's weight — that is the sentence shape the whole feed uses.
So the notification writer has to carry the actor.

In `lib/company/notify.ts`, add to `NotifyInput`:

```ts
  /** The person who caused it — rendered in the actor's weight. */
  actorName?: string | null
```

and write it on both inserts:

```ts
      actor_name: input.actorName ?? null,
```

and in `notifyMany`, `actor_name: input.actorName ?? null,`.

Then pass `actorName: context.member.name` in the mention notification
from Task 5.

- [ ] **Step 2: Give the mention a glyph**

In `lib/notifications.ts`, add to `ACTIVITY_ICON`:

```ts
  chat_mention: AtSign,
```

and import `AtSign` from `lucide-react`.

- [ ] **Step 3: Create the company channels with the workspace**

In `app/api/company/workspace/route.ts`, after the owner membership is
written, add:

```ts
    // Every workspace starts with the same three conversations. A
    // company with no channels is a company with nowhere to talk.
    //
    // The chat tables may not be installed yet, and a company without
    // chat is still a company. Log it and carry on.
    const { error: channelError } = await supabase.from("company_channels").insert([
      {
        company_id: company.id,
        slug: "general",
        name: "General",
        kind: "company",
        created_by: userId,
        created_by_name: name,
      },
      {
        company_id: company.id,
        slug: "maintenance",
        name: "Maintenance",
        kind: "company",
        created_by: userId,
        created_by_name: name,
      },
      {
        company_id: company.id,
        slug: "finance",
        name: "Finance",
        kind: "company",
        created_by: userId,
        created_by_name: name,
      },
    ])

    if (channelError) {
      console.error("[company/workspace] could not create the chat channels", channelError)
    }
```

- [ ] **Step 4: Add the Chat tab**

In `components/company/company-nav.tsx`, add to `SECTIONS`:

```ts
  { name: "Chat", href: "/dashboard/company/chat", exact: false },
```

between Allocation and Calendar — a conversation sits between the work
and the diary.

- [ ] **Step 5: Record the decisions**

In `DECISIONS.md`, add **D53 — One authorisation surface for chat.** The
writes go through the app's routes; the live feed is `postgres_changes`
on the table, which enforces the table's own RLS per subscriber. A
private broadcast channel would have meant a second answer to "who may
read this" — a `realtime.messages` policy that could drift from the
table's — and a dependency on a project setting whose value is unknown
and which also governs the existing presence and calendar channels.

Add **D54 — Unread is derived, never counted.** A per-member read
cursor, and the count is the messages after it. A counter has to be kept
in step with the messages by every writer, and the day one writer
forgets is a badge that never clears.

In `BLOCKED.md`, add **B19 — Chat has never been run against a live
database.** Patch `28-company-chat.sql` has not been applied anywhere,
and the surface was verified against a fixture with a faked session —
layout, logic and authorisation, but not live data, live RLS or live
Realtime. Applying the patch needs a human with database access and
`MIGRATION_SECRET`.

In `docs/company-workspace.md`, add a **Chat** section: what it is,
where it lives, the API, and the fact that threads, attachments and
direct messages are not in it.

- [ ] **Step 6: Checkpoint**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.json && npm run build`
Expected: all three pass.

---

## Self-Review

**Spec coverage.** Every section of the spec has a task:

| Spec section | Task |
||---|---|
| 2 — transport | Task 5 (writes), Task 6 (subscription) |
| 3 — data model | Task 3 |
| 4 — channel lifecycle | Task 3 (trigger, backfill), Task 7 (workspace channels) |
| 5 — permissions | Task 1 |
| 6 — mentions | Task 2 (resolution), Task 5 (notification) |
| 7 — API | Tasks 4, 5 |
| 8 — Realtime | Task 6 |
| 9 — the surface | Task 6 |
| 10 — error handling | Tasks 4, 5, 6 |
| 11 — testing | Tasks 1, 2, 4, 5 |
| 12 — file map | the File Structure section above |
| 13 — not in v1 | Task 7 (recorded in the docs) |
| 14 — open items | Task 7 (`BLOCKED.md` B19) |

**Gaps found and closed while writing this plan.**

- The spec's mention rule could not be implemented as written — a token
  is one word, so an "exact full-name match" was unreachable. The spec
  and the plan now both say: a full-name match (spaces removed) wins
  when it is unique, a first-name match wins when it is unique, and a
  tie at either tier mentions nobody.
- `company_unread_counts` returns a uuid-keyed map, which
  `jsonb_object_agg` cannot build. The key is cast to text.
- The read-cursor policies reached into `team_members` directly, which
  evaluates under that table's own policies. They use the new
  `company_member_id()` helper instead.
- The spec did not say how the notification carries the actor. It does
  now: `notify()` grew an `actorName`, so a mention renders as actor +
  action + object in the bell like everything else.
- The owner is not always a `team_members` row, so there may be no read
  cursor to move and no member id to mention. The read route handles the
  synthetic owner explicitly rather than writing a row that cannot
  belong to anybody.

**Type consistency.** `resolveMentions` returns `{ ids, names }` in Task
2 and Task 5 destructures `{ ids }` from it. `MESSAGE_COLUMNS` and
`CHANNEL_COLUMNS` are exported from the route modules that own them and
imported by the routes that use them. `member.id` is the team_members id
everywhere it is compared against `mention_member_ids` and
`company_channel_reads.member_id`.
