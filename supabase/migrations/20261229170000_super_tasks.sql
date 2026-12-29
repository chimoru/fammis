-- Super tasks ("Superuppgift") and tasks for a single week.
--
-- A super task has one part per chosen weekday. Every part must be approved, and
-- only then are the task's points awarded, once for the whole week. "Ej utfört" on
-- a part gives it the new status 'failed': the week's super task is lost. A parent
-- can still approve a failed or missed part, for example after a mistake.
-- The parts are ordinary task_instances. The points are stored on the week's last
-- part, so weekly_points and close_allowance_week() work without changes.
--
-- Daily and weekly tasks repeat every week, or exist only in the week that starts
-- on only_week.

alter table public.tasks
  add column is_super boolean not null default false,
  add column only_week date check (only_week is null or extract(isodow from only_week) = 1),
  add constraint tasks_super_is_daily check (not is_super or recurrence = 'daily');

-- is_super is chosen when the task is created and cannot be changed afterwards.
grant insert (is_super, only_week) on table public.tasks to authenticated;
grant update (only_week) on table public.tasks to authenticated;

-- One more allowed status; existing rows are not affected.
alter table public.task_instances
  drop constraint task_instances_status_check,
  add constraint task_instances_status_check check (status in ('todo', 'pending', 'approved', 'failed'));

-- As before, plus only_week.
create or replace function public.task_schedule(p_household_id uuid, p_member_id uuid, p_monday date)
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
    and (t.recurrence = 'once' or t.only_week is null or t.only_week = p_monday)
    and (
      (t.recurrence = 'daily' and extract(isodow from d.day)::smallint = any (t.weekdays))
      or (t.recurrence = 'weekly' and d.day = p_monday + 6)
      or (t.recurrence = 'once' and d.day = t.once_date)
    )
$$;

-- Awards (or withdraws) a super task's points for one week. Idempotent.
-- Internal: only called by ensure_task_instances() and approve_task().
create function public.settle_super_task(p_task_id uuid, p_monday date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_today date := public.stockholm_today();
  v_complete boolean;
begin
  -- The lock makes two parents who approve the last parts at once take turns.
  select t.* into v_task from public.tasks t where t.id = p_task_id for update;

  select coalesce(bool_and(ti.status = 'approved'), false) into v_complete
  from public.task_instances ti
  where ti.task_id = p_task_id and ti.due_date between p_monday and p_monday + 6;

  -- Until the week has ended, the task must still be scheduled in it (not archived
  -- halfway) and the parts that are left must exist.
  if v_complete and p_monday + 6 >= v_today then
    select count(*) > 0 and coalesce(bool_and(s.due_date < v_today or ti.id is not null), false)
      into v_complete
    from public.task_schedule(v_task.household_id, v_task.member_id, p_monday) s
    left join public.task_instances ti on ti.task_id = s.task_id and ti.due_date = s.due_date
    where s.task_id = p_task_id;
  end if;

  if not v_complete then
    update public.task_instances ti
    set points_awarded = 0
    where ti.task_id = p_task_id
      and ti.due_date between p_monday and p_monday + 6
      and ti.points_awarded > 0;
  elsif not exists (
    select 1 from public.task_instances ti
    where ti.task_id = p_task_id
      and ti.due_date between p_monday and p_monday + 6
      and ti.points_awarded > 0
  ) then
    update public.task_instances ti
    set points_awarded = v_task.points
    where ti.task_id = p_task_id
      and ti.due_date = (
        select max(l.due_date) from public.task_instances l
        where l.task_id = p_task_id and l.due_date between p_monday and p_monday + 6
      );
  end if;
end;
$$;

-- As before, plus super tasks: a part whose day has passed is only created when the
-- task has no parts at all that week. Otherwise a changed choice of weekdays would
-- add missed parts and lose a week the child has managed.
create or replace function public.ensure_task_instances(p_week_start date)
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
  join public.tasks t on t.id = s.task_id
  where not t.is_super
    or s.due_date >= v_today
    or not exists (
      select 1 from public.task_instances ti
      where ti.task_id = s.task_id and ti.due_date between v_monday and v_monday + 6
    )
  on conflict (task_id, due_date) do nothing;

  get diagnostics v_created = row_count;

  -- The parts of a week that has not ended may have changed (other weekdays, archived).
  if v_monday + 6 >= v_today then
    perform public.settle_super_task(t.id, v_monday)
    from public.tasks t
    where t.household_id = v_household
      and (v_scope is null or t.member_id = v_scope)
      and t.is_super
      and exists (
        select 1 from public.task_instances ti
        where ti.task_id = t.id and ti.due_date between v_monday and v_monday + 6 and ti.status = 'approved'
      );
  end if;

  return v_created;
end;
$$;

-- As before, plus super tasks: a part gives no points of its own, and a failed part
-- can be approved.
create or replace function public.approve_task(p_instance_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instance public.task_instances;
  v_is_super boolean;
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

  select t.is_super into v_is_super from public.tasks t where t.id = v_instance.task_id;

  update public.task_instances ti
  set status = 'approved',
      points_awarded = case when t.is_super then 0 else t.points end,
      completed_at = coalesce(ti.completed_at, now()),
      reviewed_by = public.my_member_id(),
      reviewed_at = now()
  from public.tasks t
  where ti.id = p_instance_id and t.id = ti.task_id;

  if v_is_super then
    perform public.settle_super_task(v_instance.task_id, date_trunc('week', v_instance.due_date)::date);
  end if;
end;
$$;

-- As before, plus super tasks: "Ej utfört" is final (failed) and also works on a part
-- the child has not marked, up to and including today.
create or replace function public.reject_task(p_instance_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instance public.task_instances;
  v_is_super boolean;
begin
  if not public.is_parent() then
    raise exception 'Only parents can reject tasks' using errcode = '42501';
  end if;
  select ti.* into v_instance from public.task_instances ti
  where ti.id = p_instance_id and ti.household_id = public.my_household_id();
  if not found then
    raise exception 'Task not found' using errcode = 'FM001';
  end if;
  select t.is_super into v_is_super from public.tasks t where t.id = v_instance.task_id;
  if v_instance.status <> 'pending'
    and not (v_is_super and v_instance.status = 'todo' and v_instance.due_date <= public.stockholm_today())
  then
    raise exception 'Task is not waiting for review' using errcode = 'FM002';
  end if;

  update public.task_instances
  set status = case when v_is_super then 'failed' else 'todo' end,
      completed_at = null,
      rejected_count = rejected_count + 1,
      reviewed_by = public.my_member_id(),
      reviewed_at = now()
  where id = p_instance_id;
end;
$$;

revoke execute on function public.settle_super_task(uuid, date) from public, anon, authenticated;
