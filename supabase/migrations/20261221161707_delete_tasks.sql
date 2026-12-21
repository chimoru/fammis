-- Parents can delete a task for good, including tasks that have been done.
-- Deleting the task also deletes all its task_instances (on delete cascade),
-- so the points they gave disappear from weekly_points. Weeks that were
-- already closed (allowance_weeks) keep their locked result.
-- Archiving (active = false) is still the way to stop a task but keep history.

create function public.delete_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_parent() then
    raise exception 'Only parents can delete tasks' using errcode = '42501';
  end if;
  delete from public.tasks t
  where t.id = p_task_id and t.household_id = public.my_household_id();
  if not found then
    raise exception 'Task not found' using errcode = 'FM001';
  end if;
end;
$$;

revoke execute on function public.delete_task(uuid) from public, anon;
grant execute on function public.delete_task(uuid) to authenticated;
