-- 33-platform-ownership-and-emergency-contact.sql
-- Extend Bower's existing contacts and company/property records.
-- Contacts remain the shared people/organisation directory; this does not
-- introduce a parallel platform_parties identity store.

alter table public.contacts
  add column if not exists party_type text not null default 'person'
    check (party_type in ('person', 'organisation')),
  add column if not exists linked_user_id uuid references auth.users(id) on delete set null;

create index if not exists contacts_linked_user_idx
  on public.contacts(linked_user_id) where linked_user_id is not null;

-- Property relationships are contextual links to existing directory contacts.
create table if not exists public.property_party_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete restrict,
  role text not null check (role in ('owner', 'manager', 'agent', 'agency')),
  ownership_percentage numeric(5,2),
  management_scope text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint property_party_roles_owner_share_check check (
    (role = 'owner' and ownership_percentage is not null and ownership_percentage > 0 and ownership_percentage <= 100)
    or (role <> 'owner' and ownership_percentage is null)
  ),
  unique(property_id, contact_id, role)
);

create index if not exists property_party_roles_property_idx on public.property_party_roles(property_id);
create index if not exists property_party_roles_contact_idx on public.property_party_roles(contact_id);
create index if not exists property_party_roles_user_idx on public.property_party_roles(user_id);

create or replace function public.check_property_owner_shares()
returns trigger
language plpgsql
as $$
declare
  target_property uuid;
  owner_count integer;
  share_total numeric(7,2);
begin
  if tg_op = 'DELETE' then
    target_property := old.property_id;
  else
    target_property := new.property_id;
  end if;

  select count(*), coalesce(sum(ownership_percentage), 0)
    into owner_count, share_total
    from public.property_party_roles
   where property_id = target_property and role = 'owner';

  if owner_count > 0 and share_total <> 100 then
    raise exception 'Property ownership percentages must total exactly 100 (currently %)', share_total
      using errcode = '23514';
  end if;
  return null;
end;
$$;

drop trigger if exists property_owner_shares_constraint on public.property_party_roles;
create constraint trigger property_owner_shares_constraint
after insert or update or delete on public.property_party_roles
deferrable initially deferred
for each row execute function public.check_property_owner_shares();

alter table public.property_party_roles enable row level security;

drop policy if exists property_party_roles_owner_access on public.property_party_roles;
create policy property_party_roles_owner_access on public.property_party_roles
for all
using (
  auth.uid() = user_id
  and exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = auth.uid()
  )
)
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.properties p
    where p.id = property_id and p.user_id = auth.uid()
  )
  and exists (
    select 1 from public.contacts c
    where c.id = contact_id and c.user_id = auth.uid()
  )
);

grant select, insert, update, delete on public.property_party_roles to authenticated;

-- Emergency contact email belongs to the tenant record and flows into Contacts.
alter table public.tenants
  add column if not exists emergency_contact_email text;

notify pgrst, 'reload schema';
