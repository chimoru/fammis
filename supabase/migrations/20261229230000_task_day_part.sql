-- Time of day for tasks: the child's day is split into sections (morning, during the
-- day, after school, evening). Existing tasks end up in "during the day" until a
-- parent moves them. Weekly tasks are not tied to a day, so the app ignores the value.

alter table public.tasks
  add column day_part text not null default 'day'
    check (day_part in ('morning', 'day', 'after_school', 'evening'));

grant insert (day_part), update (day_part) on table public.tasks to authenticated;
