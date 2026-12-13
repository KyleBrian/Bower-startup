# Company chat — design

**Date:** 2026-12-05
**Status:** approved
**Patch:** `28-company-chat.sql` (`p_2026_12_002`)

---

## 1. What this is

Chat is the fourth surface of the Company workspace, beside People,
Allocation and Calendar. It is company-scoped: a channel belongs to one
company, and the only people who can read it are that company's members.

It is **not** a second product and **not** a copy of Slack. The shape a
property-management company needs is:

- a few company-wide rooms (general, maintenance, finance),
- one room per landlord on the register, so a portfolio has its own
  conversation instead of being discussed in a group chat,
- @mentions that reach one person and notify them.

The ClickUp layer's other pieces — tasks as a work system, meetings,
relations, automations — are separate work and are not in this spec.

### Decisions already taken by the user

| Decision | Answer |
||---|---|
| Channel model | Company channels **plus one per landlord** |
| v1 extras | **@mentions that notify the person** |
| Who may create channels | Admins and managers |
| Who may post | **Every non-viewer** (agents and accountants included) |
| Transport | API write, `postgres_changes` read |
| Author editing | **Included** — author may edit own message, marked "edited" |
| Soft delete | **Included** — messages are soft-deleted, never removed |

---

## 2. The transport decision

Three shapes were considered.

### A — API write, `postgres_changes` read **(chosen)**

The browser posts to `POST /api/company/channels/[id]/messages`. The route
resolves the company, checks the permission, resolves mentions, inserts
the row and raises the mention notification. Live updates arrive through
`postgres_changes` on `company_messages`.

Supabase's documentation states that Realtime Postgres Changes honours
the RLS policies of the watched table: *"Realtime sends an INSERT or
UPDATE only to a subscriber whose role can read the row."* One
authorisation surface therefore decides both REST reads and live
delivery — the `company_messages` policies.

### B — API write, server broadcast (rejected)

The server pushes each new message over a `private` channel. That needs
a second authorisation surface (RLS policies on `realtime.messages`)
and makes chat depend on the project's Realtime setting *Allow public
access to channels*. Its current value is unknown, and changing it
would also decide whether the existing presence, calendar and
notification channels keep working. One answer to "who may read this"
is enough.

### C — Direct browser insert (rejected)

The browser writes to the table and RLS governs it. This moves body
validation, mention resolution and notification fan-out into database
triggers — application logic in SQL, in a codebase where every other
write goes through a route that owns it.

### What A costs

The table must be in the `supabase_realtime` publication, or the
subscription is refused. Patch 26 already does exactly this for
`notifications` and `company_events`, in a guarded block.

---

## 3. Data model

### 3.1 `company_channels`

```sql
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
```

**Slugs.** A company channel uses `general`, `maintenance`, `finance`.
A landlord channel uses `landlord-<landlord.slug>`. The prefix keeps the
two namespaces apart, and `landlord.slug` is already unique per company
so no collision is possible. A custom channel's slug is derived from
its name and disambiguated if taken.

**`kind`.** Only `company` and `landlord` exist in v1. A channel an admin
creates by hand is `company` — it is not a landlord's channel, and
nothing in the product treats it as one.

**`landlord_id` is nullable on purpose.** When a landlord is offboarded,
its channel is archived but kept, and the reference is set to null.
The conversation survives the landlord; the landlord does not survive the
offboarding.

### 3.2 `company_messages`

```sql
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
```

`company_id` is denormalised onto the row so the RLS check is a single
predicate, exactly as `company_events` does it. `author_name` is copied
onto the row because a message must still read correctly after its
author leaves the company.

`mention_member_ids` stores the **resolved** mentions, so the unread and
notification logic never has to re-parse text.

**Soft delete.** `deleted_at` marks a removed message; the row stays.
The UI renders "message removed". In a property dispute, an erasure is
worse than a blank. The author may delete their own message, and an
admin may delete any.

### 3.3 `company_channel_reads`

```sql
create table if not exists public.company_channel_reads (
  channel_id uuid not null references public.company_channels(id) on delete cascade,
  member_id uuid not null references public.team_members(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (channel_id, member_id)
);
```

**Unread is derived, never counted.** Unread = messages in the channel
newer than your cursor, excluding soft-deleted ones. There is no
`unread_count` column to drift out of step with the messages, and no
migration needed when a message is deleted.

### 3.4 Indexes

```sql
create index if not exists company_channels_company_idx
  on public.company_channels (company_id, created_at);
create index if not exists company_messages_channel_idx
  on public.company_messages (channel_id, created_at desc);
create index if not exists company_messages_company_idx
  on public.company_messages (company_id, created_at desc);
create index if not exists company_messages_mentions_idx
  on public.company_messages using gin (mention_member_ids);
```

### 3.5 RLS

Every policy uses the SECURITY DEFINER helpers patch 26 creates, so no
policy recurses into its own table.

```sql
-- Channels: any member of the company may read them.
create policy "channels_select_member" on public.company_channels
  for select using (public.is_company_member(company_id, auth.uid()));

-- Only admins and managers create channels.
create policy "channels_insert_admin" on public.company_channels
  for insert with check (
    public.company_role(company_id, auth.uid()) in ('admin','manager')
  );

-- Renaming and archiving: admins and managers.
create policy "channels_update_admin" on public.company_channels
  for update using (
    public.company_role(company_id, auth.uid()) in ('admin','manager')
  ) with check (
    public.company_role(company_id, auth.uid()) in ('admin','manager')
  );

-- Deleting a channel outright: admins only. Archiving is the normal path.
create policy "channels_delete_admin" on public.company_channels
  for delete using (public.company_role(company_id, auth.uid()) = 'admin');

-- Messages: any member of the company may read them.
create policy "messages_select_member" on public.company_messages
  for select using (public.is_company_member(company_id, auth.uid()));

-- Posting: every non-viewer. Viewers read chat but never write to it.
create policy "messages_insert_poster" on public.company_messages
  for insert with check (
    public.company_role(company_id, auth.uid()) in ('admin','manager','agent','accountant')
  );

-- Editing: the author only.
create policy "messages_update_author" on public.company_messages
  for update using (author_user_id = auth.uid())
  with check (author_user_id = auth.uid());

-- Deleting: the author, or an admin.
create policy "messages_delete_author_or_admin" on public.company_messages
  for delete using (
    author_user_id = auth.uid()
    or public.company_role(company_id, auth.uid()) = 'admin'
  );

-- The caller's own member row, without a trip through the
-- team_members policies. A SECURITY DEFINER helper, like the ones
-- patch 26 already creates.
create or replace function public.company_member_id(
  p_company_id uuid,
  p_user uuid default auth.uid()
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $
  select m.id from public.team_members m
  where m.company_id = p_company_id
    and m.user_id = p_user
    and m.status = 'active'
  limit 1;
$;

revoke execute on function public.company_member_id(uuid, uuid) from public;
revoke execute on function public.company_member_id(uuid, uuid) from anon;
grant execute on function public.company_member_id(uuid, uuid) to authenticated, service_role;

-- Read cursors: a member sees and moves only their own.
create policy "reads_select_own" on public.company_channel_reads
  for select using (
    member_id = public.company_member_id(
      (select company_id from public.company_channels where id = channel_id),
      auth.uid()
    )
  );
create policy "reads_write_own" on public.company_channel_reads
  for insert with check (
    member_id = public.company_member_id(
      (select company_id from public.company_channels where id = channel_id),
      auth.uid()
    )
  );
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
```

### 3.6 The channel list RPC

Counting unread per channel needs one round trip, not one per channel.

```sql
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
```

If this function is missing — a half-patched database — the channels
route catches the error and returns zero counts. The channel list still
works. A missing count is a smaller failure than a missing page.

### 3.7 Realtime publication

```sql
do $$
begin
  alter publication supabase_realtime add table public.company_messages;
exception when duplicate_object then
  raise notice 'public.company_messages is already in supabase_realtime';
end $$;
```

Same guarded shape patch 26 uses for `notifications` and
`company_events`.

---

## 4. Channel lifecycle

### Company channels

Created when the workspace is created, in `POST /api/company/workspace`,
alongside the company and the owner's membership: `general`,
`maintenance`, `finance`. The route is idempotent, so re-running it
does not duplicate them.

### Landlord channels

Created by a **trigger**, not by the app, so the invariant holds
however the landlord arrived:

```sql
create or replace function public.sync_landlord_channel()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.company_channels
      (company_id, slug, name, kind, landlord_id, created_by_name)
    values
      (new.company_id, 'landlord-' || new.slug, new.name, 'landlord',
       new.id, null)
    on conflict (company_id, slug) do nothing;
  elsif tg_op = 'UPDATE' then
    update public.company_channels
       set name = new.name, updated_at = now()
     where landlord_id = new.id;
  elsif tg_op = 'DELETE' then
    -- The conversation outlives the landlord.
    update public.company_channels
       set is_archived = true, landlord_id = null, updated_at = now()
     where landlord_id = old.id;
  end if;
  return new;
end;
$$;

create trigger managed_landlords_channel
  after insert or update of name or delete on public.managed_landlords
  for each row execute function public.sync_landlord_channel();
```

**Backfill.** The patch also creates channels for landlords that
already exist:

```sql
insert into public.company_channels
  (company_id, slug, name, kind, landlord_id, created_by_name)
select l.company_id, 'landlord-' || l.slug, l.name, 'landlord', l.id, l.name
  from public.managed_landlords l
 where not exists (
   select 1 from public.company_channels c
    where c.company_id = l.company_id and c.landlord_id = l.id
 );
```

### Custom channels

Admins and managers create them from the chat surface. `POST
/api/company/channels` takes a name and an optional description; the
slug is derived from the name and disambiguated if taken.

### Archiving

`is_archived` hides a channel from the list. Archived channels stay
readable by admins and managers, and their messages are kept.
Archiving is the normal way to close a channel; `DELETE` exists for
admins and removes the channel and its messages outright.

---

## 5. Permissions

Six new actions in `lib/company/permissions.ts`, read by the API, the UI
and the tests from the same matrix:

| Action | admin | manager | agent | accountant | viewer |
||---|---|---|---|---|---|
| `read_chat` | yes | yes | yes | yes | yes |
| `post_message` | yes | yes | yes | yes | **no** |
| `create_channel` | yes | yes | no | no | no |
| `manage_channel` | yes | yes | no | no | no |
| `delete_channel` | yes | **no** | no | no | no |
| `delete_any_message` | yes | **no** | no | no | no |

**Accountants post in chat.** They are read-only on the calendar, and
this is a deliberate difference: the calendar is a work surface where a
mis-entry has a calendar consequence, while chat is a discussion. The
user chose this explicitly.

**Posting is also blocked on an archived channel.** The RLS insert
policy above does not express that — it is enforced in the route, which
loads the channel and refuses to write to an archived one.

---

## 6. Mentions

The **server** resolves mentions, so a member id can never be spoofed by
the client. The client sends only the message body.

`lib/company/mentions.ts`, pure and testable:

```ts
export function resolveMentions(
  body: string,
  members: Array<{ id: string; name: string }>,
): { ids: string[]; names: string[] }
```

**Rules.** The body is scanned for `@` tokens. A token is matched
case-insensitively against each member's full name and first name.

**The token is one word.** `@ada` — not `@Ada Kamau`, because a mention
syntax that swallows spaces cannot be parsed reliably.

1. A member matches when their **first name**, lowercased, equals the
   token, or when their **full name with the space removed** does
   (`@adakamau` also finds Ada Kamau).
2. A match on the full name wins — but only when it is **unique**.
3. Otherwise a match on the first name wins — again only when it is
   **unique**.
4. If more than one member matches at the winning tier, the mention is
   **ambiguous and mentions nobody**. `@sam` with two Sams in the
   company notifies neither, rather than the wrong one.

The ambiguity rule is applied **at each tier**, so two Adams do not
stop `@AdaKamau` from reaching the one Ada Kamau.

A mention of yourself is dropped — you are already looking at it.

**Notification.** Each mentioned member gets a `chat_mention`
notification in the existing `notifications` store, through
`lib/company/notify.ts`, linking to the channel. The notification
carries the actor, so the bell renders it as *"Ada mentioned you in
Kilimani Court"* through the shared `ActivityFeed`.

**Highlighting.** The message row highlights a mention of the reader,
using the resolved ids stored on the row — no re-parsing in the client.

---

## 7. API

Every route resolves the caller's company with `requireCompanyMember`
before touching anything, and filters every query by `company_id`.
Responses are bare keys, never wrapped in `data`.

| Route | Method | Who | Returns |
||---|---|---|---|
| `/api/company/channels` | GET | any member | `{ channels, unread }` |
| `/api/company/channels` | POST | admin, manager | `{ channel }` |
| `/api/company/channels/[id]` | GET | any member | `{ channel, messages }` |
| `/api/company/channels/[id]` | PATCH | admin, manager | `{ channel }` |
| `/api/company/channels/[id]` | DELETE | admin | `{ ok }` |
| `/api/company/channels/[id]/messages` | POST | non-viewer | `{ message }` |
| `/api/company/channels/[id]/messages/[messageId]` | PATCH | author | `{ message }` |
| `/api/company/channels/[id]/messages/[messageId]` | DELETE | author, admin | `{ ok }` |
| `/api/company/channels/[id]/read` | POST | any member | `{ ok, last_read_at }` |

**Paging.** `GET /api/company/channels/[id]` takes `before` (an ISO
timestamp) and `limit` (default 50, maximum 100) and returns the newest
page of messages, oldest first inside the page, plus `has_more`. The
client scrolls up for older.

**Writing a message.** The route:

1. resolves the company and the member,
2. checks `post_message` — 403 otherwise,
3. loads the channel, checks it belongs to the company and is not
   archived — 404 otherwise,
4. validates the body (1–4000 characters after trimming) — 400 otherwise,
5. resolves mentions against the company's members,
6. inserts the message,
7. notifies each mentioned member, except the author,
8. returns the stored row.

**Marking read.** `POST /api/company/channels/[id]/read` upserts the
member's cursor with `last_read_at = now()`. It is called when the
channel is opened and when the window regains focus.

---

## 8. Realtime

One subscription for the whole chat surface:

```ts
supabase
  .channel(`company-chat-${companyId}`)
  .on(
    "postgres_changes",
    {
      event: "INSERT",
      schema: "public",
      table: "company_messages",
      filter: `company_id=eq.${companyId}`,
    },
    (payload) => { /* append, or refresh the unread counts */ },
  )
  .subscribe()
```

The topic is **not** private and carries **no** `realtime.messages`
policies. The table's own RLS decides who receives a row, and that
works regardless of the project's *Allow public access to channels*
setting — a setting whose value is unknown and which also governs the
existing presence, calendar and notification channels.

The residual exposure is the topic name itself: somebody who learns a
company id can join the topic and receive **nothing**, because the row
still has to pass the `company_messages` policy. That is the same
posture as the existing calendar and notification subscriptions, and it
is recorded as BLOCKED B3.

**Degradation.** If the subscription fails, the surface still loads and
refreshes. The subscription is a nicety; it must never take the page
down — the lesson already learned from the stand-in client that took
the workspace down because a bell could not subscribe.

---

## 9. The surface

`/dashboard/company/chat`, a fourth tab in `CompanyNav` beside People,
Allocation and Calendar.

### Desktop

Two columns. The left is the channel list: name, kind, unread badge.
The right is the conversation.

### Phone

One view at a time. The list, and then the conversation with a back
control. The list keeps the same rows as the desktop version — dense
rows, not cards, the same page flow as the rest of the workspace.

### A message row

A row, not a card: avatar, name, time, body. A mention of the reader is
highlighted. An edited message carries an "edited" marker. A deleted
message reads "message removed" and keeps its place in the order.

### The composer

A textarea at the bottom of the conversation. Enter sends, Shift+Enter
inserts a newline. Typing `@` opens a list of the company's members;
choosing one inserts their name and a space. The composer disables
itself for viewers, with a line saying why.

### Loading and empty states

- No channels at all — an empty state naming what to do.
- A channel with no messages — a line inviting the first message.
- A message load in progress — a quiet skeleton, not a spinner.

---

## 10. Error handling

| Failure | Behaviour |
||---|
| Schema not installed | The `SchemaNotice` naming patch `p_2026_12_002`, as the rest of the company section does |
| Missing `company_unread_counts` RPC | Channels list without unread counts |
| Realtime unavailable | The surface loads and refreshes; a quiet note that live updates are off |
| Message insert rejected | The message stays in the composer and the error is shown inline |
| Notification write fails | The message is still sent — a failed mention must not lose the message |
| Body too long or empty | 400 with a message the composer can show |

---

## 11. Testing

`lib/company/chat.ts` holds the pure logic, so it is testable without a
database, the way `lib/company/allocation.ts` is:

- `resolveMentions` — exact match, unique first name, ambiguous name,
  self-mention, no match, punctuation around the token.
- `unreadFor` — messages newer than the cursor, deleted messages
  excluded, a missing cursor meaning everything is unread.
- `channelSlug` — derivation, disambiguation, the landlord prefix.
- `groupMessages` — day separators.

Route tests drive the real handlers against
`tests/company/_fake-supabase.ts`, which is a real in-memory query
builder. They cover:

- a member of company A cannot read, post to, or post as company B —
  the isolation case that matters most;
- a viewer is refused a post with 403;
- an archived channel refuses a post;
- a mention raises exactly one notification, and none for the author;
- editing is refused to a non-author;
- deleting another person's message is refused to a non-admin.

---

## 12. File map

**New.**

| File | What |
||---|---|
| `supabase-setup/28-company-chat.sql` | Tables, RLS, triggers, helpers, RPC, publication |
| `lib/company/chat.ts` | Pure logic: mention resolution, unread, slugs, grouping |
| `lib/company/mentions.ts` | Mention parsing and resolution |
| `app/api/company/channels/route.ts` | List channels, create a channel |
| `app/api/company/channels/[channelId]/route.ts` | Channel detail, rename, archive, delete |
| `app/api/company/channels/[channelId]/messages/route.ts` | Post a message |
| `app/api/company/channels/[channelId]/messages/[messageId]/route.ts` | Edit, delete one message |
| `app/api/company/channels/[channelId]/read/route.ts` | Move the read cursor |
| `app/dashboard/company/chat/page.tsx` | The surface |
| `components/company/chat-surface.tsx` | The client surface: list, conversation, composer |
| `components/company/channel-list.tsx` | The channel list and its unread badges |
| `components/company/message-list.tsx` | The conversation |
| `components/company/message-composer.tsx` | The composer and the `@` list |
| `tests/company/chat.test.ts` | Pure logic |
| `tests/company/chat-mentions.test.ts` | Mention resolution |
| `tests/company/chat-authz.test.ts` | Route authorisation and isolation |

**Changed.**

| File | Change |
||---|---|
| `lib/company/permissions.ts` | Six new actions in the matrix |
| `lib/company/types.ts` | `CompanyChannel`, `CompanyMessage`, `chat_mention` in the notification union |
| `lib/company/notify.ts` | No change — it already writes to the one store |
| `lib/notifications.ts` | `chat_mention` in `ACTIVITY_ICON` |
| `lib/system.ts` | Register `p_2026_12_002` |
| `app/api/company/workspace/route.ts` | Create the three company channels |
| `components/company/company-nav.tsx` | Add the Chat tab |
| `components/dashboard/activity-feed.tsx` | Render a mention as actor–action–object |
| `BLOCKED.md`, `DECISIONS.md`, `docs/company-workspace.md` | Record the design and the open items |

---
## 13. Not in v1

Threads, attachments and direct messages were declined by the user.
Reactions can follow later — they are a small addition once messages
have ids. The ClickUp layer's other pieces (tasks as a work system,
meetings, relations, automations) are separate work.

---

## 14. Open items and risks

| Item | Status |
||---|---|
| The patch has never been applied to a database | Needs a human with DB access — the same wall as patches 26 and 27 |
| No live end-to-end run is possible in this environment | Every screen here is verified against a fixture, not live data |
| Realtime topic names remain guessable | BLOCKED B3 — RLS blocks the data, but the topic name leaks |
| Database access | Company chat uses Supabase Postgres and the same RLS policies as the rest of the workspace |
| Accountant posting rule differs from the calendar | Chosen deliberately; stated so it is a decision, not an accident |
