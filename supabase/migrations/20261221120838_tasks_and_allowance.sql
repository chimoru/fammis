-- Phase 5: tasks, task instances, points and weekly allowance.
--
-- Children read their own tasks, instances and allowance, and change instances
-- only through complete_task() / undo_complete(). Parents manage everything in
-- their household and review with approve_task() / reject_task().
-- Dates follow Europe/Stockholm; weeks start on Monday (ISO).
--
-- Custom error codes (SQLSTATE) used by the RPC functions, mapped to Swedish in
-- src/lib/errors.ts:
--   FM001 not found   FM002 wrong status   FM003 not changeable today
--   FM004 week not ended   FM005 week already closed   FM006 allowance not active

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function public.stockholm_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Europe/Stockholm')::date
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  emoji text check (emoji is null or char_length(emoji) <= 16),
  points integer not null default 10 check (points between 0 and 1000),
  recurrence text not null check (recurrence in ('daily', 'weekly', 'once')),
  -- ISO weekdays for daily tasks: 1 = Monday … 7 = Sunday.
  weekdays smallint[] not null default '{1,2,3,4,5,6,7}'
    check (weekdays <@ '{1,2,3,4,5,6,7}'::smallint[] and cardinality(weekdays) between 1 and 7),
  once_date date,
  active boolean not null default true,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (recurrence <> 'once' or once_date is not null)
);

create index tasks_household_id_idx on public.tasks (household_id);
create index tasks_member_id_idx on public.tasks (member_id);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.task_instances (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  -- Weekly tasks are due on the Sunday of their week.
  due_date date not null,
  status text not null default 'todo' check (status in ('todo', 'pending', 'approved')),
  completed_at timestamptz,
  reviewed_by uuid references public.members (id) on delete set null,
  reviewed_at timestamptz,
  points_awarded integer,
  rejected_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (task_id, due_date)
);

create index task_instances_member_due_idx on public.task_instances (member_id, due_date);
create index task_instances_household_status_idx on public.task_instances (household_id, status);

-- Per child, since children can have different amounts and goals.
create table public.allowance_settings (
  member_id uuid primary key references public.members (id) on delete cascade,
  weekly_amount numeric(10, 2) not null default 0 check (weekly_amount >= 0),
  points_goal integer not null default 1 check (points_goal between 1 and 100000),
  active boolean not null default false,
  updated_by uuid references public.members (id) on delete set null,
  updated_at timestamptz not null default now()
);

create trigger allowance_settings_set_updated_at
  before update on public.allowance_settings
  for each row execute function public.set_updated_at();

-- A closed week: the locked result, with the amount and goal that applied then.
create table public.allowance_weeks (
  member_id uuid not null references public.members (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  points integer not null,
  amount numeric(10, 2) not null,
  goal integer not null,
  reached boolean not null,
  paid_at timestamptz,
  paid_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (member_id, week_start)
);

alter table public.tasks enable row level security;
alter table public.task_instances enable row level security;
alter table public.allowance_settings enable row level security;
alter table public.allowance_weeks enable row level security;

-- Points per member and ISO week (week of the due date), approved tasks only.
-- security_invoker: the caller's RLS on task_instances applies.
create view public.weekly_points
with (security_invoker = true)
as
select
  household_id,
  member_id,
  date_trunc('week', due_date)::date as week_start,
  sum(points_awarded)::integer as points
from public.task_instances
where status = 'approved'
group by household_id, member_id, date_trunc('week', due_date);

-- ---------------------------------------------------------------------------
-- RLS policies
-- ---------------------------------------------------------------------------

-- tasks: parents manage tasks for children in their household; a child reads its own.
create policy tasks_select on public.tasks
  for select to authenticated
  using (
    household_id = (select public.my_household_id())
    and ((select public.is_parent()) or member_id = (select public.my_member_id()))
  );

create policy tasks_parent_insert on public.tasks
  for insert to authenticated
  with check (
    household_id = (select public.my_household_id())
    and (select public.is_parent())
    and (created_by is null or created_by = (select public.my_member_id()))
    and exists (
      select 1 from public.members m
      where m.id = member_id and m.household_id = (select public.my_household_id()) and m.role = 'child'
    )
  );

create policy tasks_parent_update on public.tasks
  for update to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()))
  with check (
    household_id = (select public.my_household_id())
    and exists (
      select 1 from public.members m
      where m.id = member_id and m.household_id = (select public.my_household_id()) and m.role = 'child'
    )
  );

-- task_instances: read only; all changes go through the RPC functions below.
create policy task_instances_select on public.task_instances
  for select to authenticated
  using (
    household_id = (select public.my_household_id())
    and ((select public.is_parent()) or member_id = (select public.my_member_id()))
  );

-- allowance_settings: parents edit their children's settings; a child reads its own.
create policy allowance_settings_select on public.allowance_settings
  for select to authenticated
  using (
    member_id = (select public.my_member_id())
    or (
      (select public.is_parent())
      and exists (
        select 1 from public.members m
        where m.id = member_id and m.household_id = (select public.my_household_id())
      )
    )
  );

-- Insert and update (also the update half of a supabase-js upsert, which sets
-- every sent column, member_id included) check the new row the same way.
create policy allowance_settings_parent_insert on public.allowance_settings
  for insert to authenticated
  with check (
    (select public.is_parent())
    and updated_by = (select public.my_member_id())
    and exists (
      select 1 from public.members m
      where m.id = member_id and m.household_id = (select public.my_household_id()) and m.role = 'child'
    )
  );

create policy allowance_settings_parent_update on public.allowance_settings
  for update to authenticated
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.members m
      where m.id = member_id and m.household_id = (select public.my_household_id())
    )
  )
  with check (
    (select public.is_parent())
    and updated_by = (select public.my_member_id())
    and exists (
      select 1 from public.members m
      where m.id = member_id and m.household_id = (select public.my_household_id()) and m.role = 'child'
    )
  );

-- allowance_weeks: read only; written by close_allowance_week() / mark_allowance_paid().
create policy allowance_weeks_select on public.allowance_weeks
  for select to authenticated
  using (
    member_id = (select public.my_member_id())
    or (
      (select public.is_parent())
      and exists (
        select 1 from public.members m
        where m.id = member_id and m.household_id = (select public.my_household_id())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Task instances for a week
-- ---------------------------------------------------------------------------

-- Which (task, member, due date) should exist in the week starting p_monday.
-- Internal: only called by ensure_task_instances().
create function public.task_schedule(p_household_id uuid, p_member_id uuid, p_monday date)
returns table (task_id uuid, member_id uuid, due_date date)
language sql
stable
set search_path = ''
as $$
  select t.id, t.member_id, d.day
  from public.tasks t
  cross join lateral (
    select (p_monday + i)::date as day from generate_series(0, 6) as i
  ) d
  where t.household_id = p_household_id
    and (p_member_id is null or t.member_id = p_member_id)
    and t.active
    -- Not before the day the task was created.
    and d.day >= (t.created_at at time zone 'Europe/Stockholm')::date
    and (
      (t.recurrence = 'daily' and extract(isodow from d.day)::smallint = any (t.weekdays))
      or (t.recurrence = 'weekly' and d.day = p_monday + 6)
      or (t.recurrence = 'once' and d.day = t.once_date)
    )
$$;

-- Idempotent: creates missing instances for the week (all children for a
-- parent, own tasks for a child). Also removes not-yet-done instances from
-- today onwards that no longer match (task archived or its days changed).
create function public.ensure_task_instances(p_week_start date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_member uuid := public.my_member_id();
  v_scope uuid;
  v_monday date := date_trunc('week', p_week_start)::date;
  v_today date := public.stockholm_today();
  v_created integer;
begin
  if v_household is null then
    raise exception 'Not a household member' using errcode = '42501';
  end if;
  -- Parents: every child in the household. Children: only themselves.
  v_scope := case when public.is_parent() then null else v_member end;

  delete from public.task_instances ti
  where ti.household_id = v_household
    and (v_scope is null or ti.member_id = v_scope)
    and ti.status = 'todo'
    and ti.due_date between greatest(v_monday, v_today) and v_monday + 6
    and not exists (
      select 1 from public.task_schedule(v_household, v_scope, v_monday) s
      where s.task_id = ti.task_id and s.due_date = ti.due_date
    );

  insert into public.task_instances (household_id, task_id, member_id, due_date)
  select v_household, s.task_id, s.member_id, s.due_date
  from public.task_schedule(v_household, v_scope, v_monday) s
  on conflict (task_id, due_date) do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- Can a child change this instance today? Daily/once: only on the day.
-- Weekly: any day of its week (Monday … Sunday).
create function public.task_is_open(p_recurrence text, p_due_date date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_recurrence = 'weekly'
      then public.stockholm_today() between p_due_date - 6 and p_due_date
    else public.stockholm_today() = p_due_date
  end
$$;

-- ---------------------------------------------------------------------------
-- Child RPCs
-- ---------------------------------------------------------------------------

-- todo → pending ("waiting for mum/dad").
create function public.complete_task(p_instance_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instance public.task_instances;
  v_recurrence text;
begin
  select ti.* into v_instance from public.task_instances ti where ti.id = p_instance_id;
  if not found or v_instance.member_id is distinct from public.my_member_id() then
    raise exception 'Task not found' using errcode = 'FM001';
  end if;
  if v_instance.status <> 'todo' then
    raise exception 'Task is not to do' using errcode = 'FM002';
  end if;
  select t.recurrence into v_recurrence from public.tasks t where t.id = v_instance.task_id;
  if not public.task_is_open(v_recurrence, v_instance.due_date) then
    raise exception 'Task cannot be changed today' using errcode = 'FM003';
  end if;

  update public.task_instances
  set status = 'pending', completed_at = now()
  where id = p_instance_id;
end;
$$;

-- pending → todo (the child changed its mind).
create function public.undo_complete(p_instance_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instance public.task_instances;
  v_recurrence text;
begin
  select ti.* into v_instance from public.task_instances ti where ti.id = p_instance_id;
  if not found or v_instance.member_id is distinct from public.my_member_id() then
    raise exception 'Task not found' using errcode = 'FM001';
  end if;
  if v_instance.status <> 'pending' then
    raise exception 'Task is not waiting for review' using errcode = 'FM002';
  end if;
  select t.recurrence into v_recurrence from public.tasks t where t.id = v_instance.task_id;
  if not public.task_is_open(v_recurrence, v_instance.due_date) then
    raise exception 'Task cannot be changed today' using errcode = 'FM003';
  end if;

  update public.task_instances
  set status = 'todo', completed_at = null
  where id = p_instance_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Parent RPCs
-- ---------------------------------------------------------------------------

-- pending → approved ("Bekräfta"). Also todo → approved: the parent marks the
-- task as done on the child's behalf. Awards the task's current points.
create function public.approve_task(p_instance_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instance public.task_instances;
begin
  if not public.is_parent() then
    raise exception 'Only parents can approve tasks' using errcode = '42501';
  end if;
  select ti.* into v_instance from public.task_instances ti
  where ti.id = p_instance_id and ti.household_id = public.my_household_id();
  if not found then
    raise exception 'Task not found' using errcode = 'FM001';
  end if;
  if v_instance.status = 'approved' then
    raise exception 'Task is already approved' using errcode = 'FM002';
  end if;

  update public.task_instances ti
  set status = 'approved',
      points_awarded = t.points,
      completed_at = coalesce(ti.completed_at, now()),
      reviewed_by = public.my_member_id(),
      reviewed_at = now()
  from public.tasks t
  where ti.id = p_instance_id and t.id = ti.task_id;
end;
$$;

-- pending → todo ("Ej utfört").
create function public.reject_task(p_instance_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instance public.task_instances;
begin
  if not public.is_parent() then
    raise exception 'Only parents can reject tasks' using errcode = '42501';
  end if;
  select ti.* into v_instance from public.task_instances ti
  where ti.id = p_instance_id and ti.household_id = public.my_household_id();
  if not found then
    raise exception 'Task not found' using errcode = 'FM001';
  end if;
  if v_instance.status <> 'pending' then
    raise exception 'Task is not waiting for review' using errcode = 'FM002';
  end if;

  update public.task_instances
  set status = 'todo',
      completed_at = null,
      rejected_count = rejected_count + 1,
      reviewed_by = public.my_member_id(),
      reviewed_at = now()
  where id = p_instance_id;
end;
$$;

-- "Stäng veckan": locks the week's result with the amount and goal that apply now.
-- Threshold rule: points >= goal gives the whole weekly amount, otherwise 0 kr.
create function public.close_allowance_week(p_member_id uuid, p_week_start date)
returns public.allowance_weeks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_monday date := date_trunc('week', p_week_start)::date;
  v_settings public.allowance_settings;
  v_points integer;
  v_week public.allowance_weeks;
begin
  if not public.is_parent() then
    raise exception 'Only parents can close weeks' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.members m
    where m.id = p_member_id and m.household_id = public.my_household_id() and m.role = 'child'
  ) then
    raise exception 'Child not found' using errcode = 'FM001';
  end if;
  if v_monday + 6 >= public.stockholm_today() then
    raise exception 'The week has not ended yet' using errcode = 'FM004';
  end if;

  select s.* into v_settings from public.allowance_settings s where s.member_id = p_member_id;
  if not found or not v_settings.active then
    raise exception 'Allowance is not active for this child' using errcode = 'FM006';
  end if;

  select coalesce(sum(ti.points_awarded), 0)::integer into v_points
  from public.task_instances ti
  where ti.member_id = p_member_id
    and ti.status = 'approved'
    and ti.due_date between v_monday and v_monday + 6;

  insert into public.allowance_weeks (member_id, week_start, points, amount, goal, reached)
  values (
    p_member_id,
    v_monday,
    v_points,
    case when v_points >= v_settings.points_goal then v_settings.weekly_amount else 0 end,
    v_settings.points_goal,
    v_points >= v_settings.points_goal
  )
  on conflict (member_id, week_start) do nothing
  returning * into v_week;

  if v_week.member_id is null then
    raise exception 'The week is already closed' using errcode = 'FM005';
  end if;
  return v_week;
end;
$$;

-- "Markera som utbetald".
create function public.mark_allowance_paid(p_member_id uuid, p_week_start date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_parent() then
    raise exception 'Only parents can mark allowance as paid' using errcode = '42501';
  end if;

  update public.allowance_weeks w
  set paid_at = now(), paid_by = public.my_member_id()
  where w.member_id = p_member_id
    and w.week_start = date_trunc('week', p_week_start)::date
    and w.paid_at is null
    and exists (
      select 1 from public.members m
      where m.id = w.member_id and m.household_id = public.my_household_id()
    );
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on table public.tasks from anon, authenticated;
revoke all on table public.task_instances from anon, authenticated;
revoke all on table public.allowance_settings from anon, authenticated;
revoke all on table public.allowance_weeks from anon, authenticated;
revoke all on table public.weekly_points from anon, authenticated;

-- Tasks are archived (active = false), never deleted from the client: that
-- would also delete the points history.
grant select on table public.tasks to authenticated;
grant insert (household_id, member_id, title, emoji, points, recurrence, weekdays, once_date, active, created_by)
  on table public.tasks to authenticated;
grant update (member_id, title, emoji, points, recurrence, weekdays, once_date, active)
  on table public.tasks to authenticated;

grant select on table public.task_instances to authenticated;
grant select on table public.weekly_points to authenticated;

-- allowance_settings is upserted on member_id, so every sent column needs UPDATE.
grant select on table public.allowance_settings to authenticated;
grant insert (member_id, weekly_amount, points_goal, active, updated_by)
  on table public.allowance_settings to authenticated;
grant update (member_id, weekly_amount, points_goal, active, updated_by)
  on table public.allowance_settings to authenticated;

grant select on table public.allowance_weeks to authenticated;

grant all on table public.tasks to service_role;
grant all on table public.task_instances to service_role;
grant all on table public.allowance_settings to service_role;
grant all on table public.allowance_weeks to service_role;
grant select on table public.weekly_points to service_role;

revoke execute on function public.stockholm_today() from public, anon;
revoke execute on function public.task_schedule(uuid, uuid, date) from public, anon, authenticated;
revoke execute on function public.task_is_open(text, date) from public, anon;
revoke execute on function public.ensure_task_instances(date) from public, anon;
revoke execute on function public.complete_task(uuid) from public, anon;
revoke execute on function public.undo_complete(uuid) from public, anon;
revoke execute on function public.approve_task(uuid) from public, anon;
revoke execute on function public.reject_task(uuid) from public, anon;
revoke execute on function public.close_allowance_week(uuid, date) from public, anon;
revoke execute on function public.mark_allowance_paid(uuid, date) from public, anon;

grant execute on function public.stockholm_today() to authenticated, service_role;
grant execute on function public.task_is_open(text, date) to authenticated, service_role;
grant execute on function public.ensure_task_instances(date) to authenticated;
grant execute on function public.complete_task(uuid) to authenticated;
grant execute on function public.undo_complete(uuid) to authenticated;
grant execute on function public.approve_task(uuid) to authenticated;
grant execute on function public.reject_task(uuid) to authenticated;
grant execute on function public.close_allowance_week(uuid, date) to authenticated;
grant execute on function public.mark_allowance_paid(uuid, date) to authenticated;
