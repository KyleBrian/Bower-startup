-- 54-property-ownership-verification-state.sql
-- Preserve legacy property records without inventing legal owners, while
-- making verified ownership an enforceable database invariant.
--
-- Existing properties are explicitly marked unverified. The existing
-- save_property_management / replace_property_party_roles transaction
-- requires at least one owner and exactly 100% of shares; the trigger below
-- promotes a property to verified only after those owner rows exist.

alter table public.properties
  add column if not exists ownership_status text not null default 'unverified';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.properties'::regclass
       and conname = 'properties_ownership_status_check'
  ) then
    alter table public.properties
      add constraint properties_ownership_status_check
      check (ownership_status in ('unverified', 'verified'));
  end if;
end;
$$;

-- Once verified, ownership cannot be silently downgraded to bypass the
-- deferred ownership-integrity constraint. A legal transfer is recorded by
-- replacing the owner set with the new complete 100% allocation.
create or replace function public.prevent_property_ownership_downgrade()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if old.ownership_status = 'verified' and new.ownership_status <> 'verified' then
    raise exception 'verified_property_ownership_cannot_be_downgraded'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_property_ownership_downgrade() from public, anon, authenticated;

drop trigger if exists property_ownership_no_downgrade on public.properties;
create trigger property_ownership_no_downgrade
before update of ownership_status on public.properties
for each row execute function public.prevent_property_ownership_downgrade();

-- A valid complete owner set promotes the property. This deliberately does
-- not promote on a partial allocation, and it never downgrades a verified
-- property when rows are being replaced inside one transaction.
create or replace function public.mark_property_ownership_verified()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_owner_count integer;
  v_share_total numeric(7,2);
begin
  if new.role <> 'owner' then
    return new;
  end if;

  select count(*), coalesce(sum(ownership_percentage), 0)
    into v_owner_count, v_share_total
    from public.property_party_roles
   where property_id = new.property_id
     and role = 'owner';

  if v_owner_count > 0 and v_share_total = 100 then
    update public.properties
       set ownership_status = 'verified'
     where id = new.property_id
       and ownership_status = 'unverified';
  end if;

  return new;
end;
$$;
revoke all on function public.mark_property_ownership_verified() from public, anon, authenticated;

drop trigger if exists property_owner_mark_verified on public.property_party_roles;
create trigger property_owner_mark_verified
after insert or update of role, ownership_percentage on public.property_party_roles
for each row execute function public.mark_property_ownership_verified();

-- Check both owner rows and property status at transaction commit. Legacy
-- unverified records may remain ownerless until their legal ownership is
-- confirmed; once any owner rows are recorded they must total exactly 100%.
-- A verified property must always retain at least one legal owner and 100%.
create or replace function public.check_property_owner_shares()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_property_ids uuid[];
  v_property_id uuid;
  v_ownership_status text;
  v_owner_count integer;
  v_share_total numeric(7,2);
begin
  if tg_table_name = 'properties' then
    if tg_op = 'DELETE' then
      v_property_ids := array[old.id];
    else
      v_property_ids := array[new.id];
    end if;
  else
    if tg_op = 'DELETE' then
      v_property_ids := array[old.property_id];
    elsif tg_op = 'UPDATE' then
      v_property_ids := array[old.property_id, new.property_id];
    else
      v_property_ids := array[new.property_id];
    end if;
  end if;

  foreach v_property_id in array v_property_ids loop
    if v_property_id is null then
      continue;
    end if;

    select ownership_status
      into v_ownership_status
      from public.properties
     where id = v_property_id;

    -- Property deletion cascades its relationship rows. There is no
    -- surviving property whose ownership invariant needs to be enforced.
    if not found then
      continue;
    end if;

    select count(*), coalesce(sum(ownership_percentage), 0)
      into v_owner_count, v_share_total
      from public.property_party_roles
     where property_id = v_property_id
       and role = 'owner';

    if (v_ownership_status = 'verified' and v_owner_count = 0)
       or (v_owner_count > 0 and v_share_total <> 100) then
      raise exception
        'property ownership must include legal owners totaling exactly 100%% (property %, owners %, total %)',
        v_property_id, v_owner_count, v_share_total
        using errcode = '23514';
    end if;
  end loop;

  return null;
end;
$$;
revoke all on function public.check_property_owner_shares() from public, anon, authenticated;

drop trigger if exists property_owner_shares_constraint on public.property_party_roles;
create constraint trigger property_owner_shares_constraint
after insert or update or delete on public.property_party_roles
deferrable initially deferred
for each row execute function public.check_property_owner_shares();

drop trigger if exists properties_owner_shares_constraint on public.properties;
create constraint trigger properties_owner_shares_constraint
after insert or update on public.properties
deferrable initially deferred
for each row execute function public.check_property_owner_shares();

create index if not exists properties_ownership_status_idx
  on public.properties(ownership_status);

notify pgrst, 'reload schema';
