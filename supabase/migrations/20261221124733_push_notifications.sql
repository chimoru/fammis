-- Phase 6: push notifications and app badge.
--
-- When a child marks a task as done (status becomes 'pending'), a trigger asks
-- the Edge Function notify-parents to send a push to every parent's devices.
-- This is what a Supabase "Database Webhook" does, written as a migration
-- (pg_net + trigger) so it is versioned like everything else.

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Push subscriptions: one row per device and browser. Everyone manages their own.
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 2000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  created_at timestamptz not null default now()
);

create index push_subscriptions_member_id_idx on public.push_subscriptions (member_id);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_own_select on public.push_subscriptions
  for select to authenticated
  using (member_id = (select public.my_member_id()));

-- Insert and update (also the update half of a supabase-js upsert on endpoint,
-- which sets every sent column) only for the caller's own member.
create policy push_subscriptions_own_insert on public.push_subscriptions
  for insert to authenticated
  with check (member_id = (select public.my_member_id()));

create policy push_subscriptions_own_update on public.push_subscriptions
  for update to authenticated
  using (member_id = (select public.my_member_id()))
  with check (member_id = (select public.my_member_id()));

create policy push_subscriptions_own_delete on public.push_subscriptions
  for delete to authenticated
  using (member_id = (select public.my_member_id()));

revoke all on table public.push_subscriptions from anon, authenticated;
grant select, delete on table public.push_subscriptions to authenticated;
grant insert (member_id, endpoint, p256dh, auth, user_agent)
  on table public.push_subscriptions to authenticated;
grant update (member_id, endpoint, p256dh, auth, user_agent)
  on table public.push_subscriptions to authenticated;
grant all on table public.push_subscriptions to service_role;

-- ---------------------------------------------------------------------------
-- Notify parents when a task waits for review
-- ---------------------------------------------------------------------------

-- When the parents were last notified about this instance. notify-parents only
-- sends if this is older than completed_at, so repeated calls never send twice.
alter table public.task_instances add column notified_at timestamptz;

-- The function URL is public information (it is also in the built app).
create function public.notify_parents_on_pending()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://xcmtxotdhttyrnhbhzsk.supabase.co/functions/v1/notify-parents',
    body := jsonb_build_object('instance_id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

revoke execute on function public.notify_parents_on_pending() from public, anon, authenticated;

create trigger task_instances_notify_parents
  after update of status on public.task_instances
  for each row
  when (new.status = 'pending' and old.status is distinct from 'pending')
  execute function public.notify_parents_on_pending();
