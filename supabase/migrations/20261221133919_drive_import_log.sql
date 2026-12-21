-- Phase 7: which Google Drive files have been imported. drive-import writes it
-- (service role) so a file is never imported twice, even if moving it to the
-- "Importerat" folder is not possible. Parents can read their household's log.

create table public.drive_import_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  file_id text not null,
  file_name text not null,
  status text not null check (status in ('imported', 'failed')),
  recipe_id uuid references public.recipes (id) on delete set null,
  message text,
  created_at timestamptz not null default now(),
  unique (household_id, file_id)
);

alter table public.drive_import_log enable row level security;

create policy drive_import_log_parent_select on public.drive_import_log
  for select to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()));

revoke all on table public.drive_import_log from anon, authenticated;
grant select on table public.drive_import_log to authenticated;
grant all on table public.drive_import_log to service_role;
