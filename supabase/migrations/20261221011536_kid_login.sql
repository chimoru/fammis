-- Phase 4: kid login and kids' devices (iPad mode).
--
-- member_secrets and kid_devices hold PIN hashes and device token hashes. The
-- client never reads or writes them directly: only Edge Functions (service role)
-- do. Parents get exactly what they need through the RPC functions below.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.member_secrets (
  member_id uuid primary key references public.members (id) on delete cascade,
  -- PBKDF2 hash of the 4-digit PIN; null = login without PIN (single-child device).
  pin_hash text,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.kid_devices (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- SHA-256 of the random device token kept in the device's localStorage.
  token_hash text not null unique,
  name text not null check (char_length(trim(name)) between 1 and 60),
  -- Set: a single child's device (opens directly, no PIN).
  -- Null: a shared device (profile picker + PIN).
  member_id uuid references public.members (id) on delete cascade,
  created_by uuid references public.members (id) on delete set null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index kid_devices_household_id_idx on public.kid_devices (household_id);

alter table public.member_secrets enable row level security;
alter table public.kid_devices enable row level security;
-- No policies on purpose: no access for anon/authenticated, even with grants.

create trigger member_secrets_set_updated_at
  before update on public.member_secrets
  for each row execute function public.set_updated_at();

revoke all on table public.member_secrets from anon, authenticated;
revoke all on table public.kid_devices from anon, authenticated;
grant all on table public.member_secrets to service_role;
grant all on table public.kid_devices to service_role;

-- ---------------------------------------------------------------------------
-- RPC functions for parents (security definer, checked against the caller)
-- ---------------------------------------------------------------------------

-- Login status of the household's children (never the PIN hash itself).
create function public.list_kid_logins()
returns table (member_id uuid, has_login boolean, has_pin boolean, locked_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    m.user_id is not null,
    coalesce(s.pin_hash is not null, false),
    case when s.locked_until > now() then s.locked_until end
  from public.members m
  left join public.member_secrets s on s.member_id = m.id
  where m.household_id = public.my_household_id()
    and m.role = 'child'
    and public.is_parent()
$$;

-- Active kids' devices of the household.
create function public.list_kid_devices()
returns table (
  id uuid,
  name text,
  member_id uuid,
  created_at timestamptz,
  last_used_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.name, d.member_id, d.created_at, d.last_used_at
  from public.kid_devices d
  where d.household_id = public.my_household_id()
    and d.revoked_at is null
    and public.is_parent()
  order by d.created_at desc
$$;

-- Revoke a device: its token stops working; the device shows the login page.
create function public.revoke_kid_device(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_parent() then
    raise exception 'Only parents can revoke devices' using errcode = '42501';
  end if;

  update public.kid_devices
  set revoked_at = now()
  where id = p_device_id
    and household_id = public.my_household_id()
    and revoked_at is null;

  return found;
end;
$$;

revoke execute on function public.list_kid_logins() from public, anon;
revoke execute on function public.list_kid_devices() from public, anon;
revoke execute on function public.revoke_kid_device(uuid) from public, anon;
grant execute on function public.list_kid_logins() to authenticated;
grant execute on function public.list_kid_devices() to authenticated;
grant execute on function public.revoke_kid_device(uuid) to authenticated;
