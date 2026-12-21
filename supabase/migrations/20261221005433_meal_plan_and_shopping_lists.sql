-- Phase 3: weekly dinner plan and shopping lists. Parents only, like recipes.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One dinner per day: either a recipe or free text ("Rester", "Pizza ute").
create table public.meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  date date not null,
  -- set null: deleting a recipe leaves an empty day instead of failing.
  recipe_id uuid references public.recipes (id) on delete set null,
  free_text text check (free_text is null or char_length(trim(free_text)) between 1 and 100),
  servings integer check (servings is null or servings between 1 and 100),
  created_at timestamptz not null default now(),
  unique (household_id, date),
  check (recipe_id is null or free_text is null)
);

create index meal_plan_entries_recipe_id_idx on public.meal_plan_entries (recipe_id);

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Monday of the planned week the list was generated from.
  week_start date,
  title text not null check (char_length(trim(title)) between 1 and 100),
  created_at timestamptz not null default now()
);

create index shopping_lists_household_id_idx on public.shopping_lists (household_id, created_at desc);

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  amount numeric check (amount is null or amount >= 0),
  unit text check (unit is null or char_length(unit) <= 20),
  note text check (note is null or char_length(note) <= 300),
  checked boolean not null default false,
  source text not null default 'manual' check (source in ('plan', 'manual')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index shopping_list_items_list_id_idx on public.shopping_list_items (list_id, position);

alter table public.meal_plan_entries enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;

-- ---------------------------------------------------------------------------
-- RLS policies: parents in the same household only
-- ---------------------------------------------------------------------------

create policy meal_plan_entries_parent_select on public.meal_plan_entries
  for select to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()));

-- Insert and update (also the update half of an upsert, which sets every sent
-- column) check the new row the same way: own household, own recipes only.
create policy meal_plan_entries_parent_insert on public.meal_plan_entries
  for insert to authenticated
  with check (
    household_id = (select public.my_household_id())
    and (select public.is_parent())
    and (
      recipe_id is null
      or exists (
        select 1 from public.recipes r
        where r.id = recipe_id and r.household_id = (select public.my_household_id())
      )
    )
  );

create policy meal_plan_entries_parent_update on public.meal_plan_entries
  for update to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()))
  with check (
    household_id = (select public.my_household_id())
    and (select public.is_parent())
    and (
      recipe_id is null
      or exists (
        select 1 from public.recipes r
        where r.id = recipe_id and r.household_id = (select public.my_household_id())
      )
    )
  );

create policy meal_plan_entries_parent_delete on public.meal_plan_entries
  for delete to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()));

create policy shopping_lists_parent_all on public.shopping_lists
  for all to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()))
  with check (household_id = (select public.my_household_id()) and (select public.is_parent()));

create policy shopping_list_items_parent_all on public.shopping_list_items
  for all to authenticated
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.shopping_lists l
      where l.id = list_id and l.household_id = (select public.my_household_id())
    )
  )
  with check (
    (select public.is_parent())
    and exists (
      select 1 from public.shopping_lists l
      where l.id = list_id and l.household_id = (select public.my_household_id())
    )
  );

-- ---------------------------------------------------------------------------
-- create_shopping_list: creates a list and its items in one transaction.
-- security invoker, so RLS applies.
--   p_items: [{ name, amount, unit, note }, …] in display order (source = 'plan')
-- ---------------------------------------------------------------------------

create function public.create_shopping_list(p_week_start date, p_title text, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_parent() then
    raise exception 'Only parents can create shopping lists' using errcode = '42501';
  end if;

  insert into public.shopping_lists (household_id, week_start, title)
  values (public.my_household_id(), p_week_start, trim(p_title))
  returning id into v_id;

  if jsonb_typeof(p_items) = 'array' then
    insert into public.shopping_list_items (list_id, name, amount, unit, note, source, position)
    select
      v_id,
      trim(i.value ->> 'name'),
      (i.value ->> 'amount')::numeric,
      nullif(trim(i.value ->> 'unit'), ''),
      nullif(trim(i.value ->> 'note'), ''),
      'plan',
      (i.ord - 1)::integer
    from jsonb_array_elements(p_items) with ordinality as i (value, ord);
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on table public.meal_plan_entries from anon, authenticated;
revoke all on table public.shopping_lists from anon, authenticated;
revoke all on table public.shopping_list_items from anon, authenticated;

-- meal_plan_entries is upserted on (household_id, date), so every sent column
-- needs UPDATE (see CLAUDE.md "Upserts").
grant select, delete on table public.meal_plan_entries to authenticated;
grant insert (household_id, date, recipe_id, free_text, servings)
  on table public.meal_plan_entries to authenticated;
grant update (household_id, date, recipe_id, free_text, servings)
  on table public.meal_plan_entries to authenticated;

grant select, delete on table public.shopping_lists to authenticated;
grant insert (household_id, week_start, title) on table public.shopping_lists to authenticated;
grant update (title) on table public.shopping_lists to authenticated;

grant select, delete on table public.shopping_list_items to authenticated;
grant insert (list_id, name, amount, unit, note, checked, source, position)
  on table public.shopping_list_items to authenticated;
grant update (name, amount, unit, note, checked, position)
  on table public.shopping_list_items to authenticated;

grant all on table public.meal_plan_entries to service_role;
grant all on table public.shopping_lists to service_role;
grant all on table public.shopping_list_items to service_role;

revoke execute on function public.create_shopping_list(date, text, jsonb) from public, anon;
grant execute on function public.create_shopping_list(date, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: both parents see checked items and new items immediately.
-- Realtime applies the same RLS policies, so only the household's parents
-- receive the changes.
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.shopping_list_items;
