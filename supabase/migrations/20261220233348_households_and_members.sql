-- Phase 1: households, family members, RLS helper functions and policies.
--
-- Note: the project has "Grant API access to new tables automatically" turned off,
-- so every table and function below gets explicit grants.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Null for family members without a login (e.g. children).
  user_id uuid unique references auth.users (id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  role text not null check (role in ('parent', 'child')),
  avatar_emoji text check (avatar_emoji is null or char_length(avatar_emoji) <= 16),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index members_household_id_idx on public.members (household_id);

alter table public.households enable row level security;
alter table public.members enable row level security;

-- ---------------------------------------------------------------------------
-- Helper functions used by RLS policies.
-- security definer: they read members without being blocked by RLS themselves.
-- ---------------------------------------------------------------------------

create function public.my_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.members m where m.user_id = (select auth.uid())
$$;

create function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id from public.members m where m.user_id = (select auth.uid())
$$;

create function public.is_parent()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.user_id = (select auth.uid()) and m.role = 'parent'
  )
$$;

-- ---------------------------------------------------------------------------
-- create_household: first-time setup for a signed-in parent who does not yet
-- belong to a household. Creates the household and the caller's parent member.
-- (Open sign-up is disabled, so only manually created or invited users can sign in.
-- Invited parents already get a member row from the invite-parent Edge Function.)
-- ---------------------------------------------------------------------------

create function public.create_household(household_name text, parent_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  new_household_id uuid;
begin
  if caller is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if exists (select 1 from public.members where user_id = caller) then
    raise exception 'User already belongs to a household' using errcode = 'P0001';
  end if;

  insert into public.households (name)
  values (trim(household_name))
  returning id into new_household_id;

  insert into public.members (household_id, user_id, display_name, role, sort_order)
  values (new_household_id, caller, trim(parent_display_name), 'parent', 0);

  return new_household_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS policies
-- ---------------------------------------------------------------------------

-- households: everyone in the household can read it; only parents can rename it.
-- Households are created through create_household() only, never deleted from the client.
create policy households_select_own on public.households
  for select to authenticated
  using (id = (select public.my_household_id()));

create policy households_update_parent on public.households
  for update to authenticated
  using (id = (select public.my_household_id()) and (select public.is_parent()))
  with check (id = (select public.my_household_id()));

-- members: everyone in the household can read members (children see names/avatars).
create policy members_select_own_household on public.members
  for select to authenticated
  using (household_id = (select public.my_household_id()));

-- Parents add children without an account. Parent members are created by
-- create_household() or the invite-parent Edge Function.
create policy members_insert_child_by_parent on public.members
  for insert to authenticated
  with check (
    household_id = (select public.my_household_id())
    and (select public.is_parent())
    and role = 'child'
    and user_id is null
  );

-- Parents edit members in their household (allowed columns are limited by grants).
create policy members_update_by_parent on public.members
  for update to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()))
  with check (household_id = (select public.my_household_id()));

-- Parents delete children without an account. Parents and children with a
-- login are never deleted from the client.
create policy members_delete_child_by_parent on public.members
  for delete to authenticated
  using (
    household_id = (select public.my_household_id())
    and (select public.is_parent())
    and role = 'child'
    and user_id is null
  );

-- ---------------------------------------------------------------------------
-- Grants (explicit, since tables are not exposed automatically)
-- ---------------------------------------------------------------------------

revoke all on table public.households from anon, authenticated;
revoke all on table public.members from anon, authenticated;

grant select on table public.households to authenticated;
grant update (name) on table public.households to authenticated;

grant select on table public.members to authenticated;
-- user_id is not insertable/updatable from the client: accounts are linked server-side.
grant insert (household_id, display_name, role, avatar_emoji, color, sort_order)
  on table public.members to authenticated;
grant update (display_name, avatar_emoji, color, sort_order)
  on table public.members to authenticated;
grant delete on table public.members to authenticated;

-- Edge Functions use the service role.
grant all on table public.households to service_role;
grant all on table public.members to service_role;

revoke execute on function public.my_member_id() from public, anon;
revoke execute on function public.my_household_id() from public, anon;
revoke execute on function public.is_parent() from public, anon;
revoke execute on function public.create_household(text, text) from public, anon;

grant execute on function public.my_member_id() to authenticated, service_role;
grant execute on function public.my_household_id() to authenticated, service_role;
grant execute on function public.is_parent() to authenticated, service_role;
grant execute on function public.create_household(text, text) to authenticated;
