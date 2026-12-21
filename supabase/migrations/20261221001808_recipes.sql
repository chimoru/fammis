-- Phase 2: recipes, ingredients, ratings, pantry staples and recipe images.
-- Food data is for parents only: children (and anon) get no access at all.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  source_url text check (source_url is null or char_length(source_url) <= 2000),
  servings integer check (servings is null or servings between 1 and 100),
  time_minutes integer check (time_minutes is null or time_minutes between 1 and 10000),
  steps text[] not null default '{}',
  tags text[] not null default '{}',
  -- Path in the recipe-images bucket: <household_id>/<recipe_id>.webp
  image_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipes_household_id_idx on public.recipes (household_id);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position integer not null default 0,
  amount numeric check (amount is null or amount >= 0),
  unit text check (unit is null or char_length(unit) <= 20),
  name text not null check (char_length(trim(name)) between 1 and 200),
  note text check (note is null or char_length(note) <= 200),
  group_name text check (group_name is null or char_length(group_name) <= 100),
  created_at timestamptz not null default now()
);

create index recipe_ingredients_recipe_id_idx on public.recipe_ingredients (recipe_id, position);

create table public.recipe_ratings (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  rated_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (recipe_id, member_id)
);

create index recipe_ratings_member_id_idx on public.recipe_ratings (member_id);

-- Pantry staples ("basvaror"): salt, water, oil … listed separately on shopping lists.
create table public.pantry_staples (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);

create unique index pantry_staples_household_name_idx
  on public.pantry_staples (household_id, lower(trim(name)));

alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_ratings enable row level security;
alter table public.pantry_staples enable row level security;

-- Keep recipes.updated_at current on every update.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS policies: parents in the same household only
-- ---------------------------------------------------------------------------

create policy recipes_parent_select on public.recipes
  for select to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()));

create policy recipes_parent_insert on public.recipes
  for insert to authenticated
  with check (
    household_id = (select public.my_household_id())
    and (select public.is_parent())
    and (created_by is null or created_by = (select public.my_member_id()))
  );

create policy recipes_parent_update on public.recipes
  for update to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()))
  with check (household_id = (select public.my_household_id()));

create policy recipes_parent_delete on public.recipes
  for delete to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()));

-- Ingredients follow their recipe.
create policy recipe_ingredients_parent_all on public.recipe_ingredients
  for all to authenticated
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
  )
  with check (
    (select public.is_parent())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
  );

-- Ratings: parents set ratings for any member of their own household.
create policy recipe_ratings_parent_select on public.recipe_ratings
  for select to authenticated
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
  );

create policy recipe_ratings_parent_insert on public.recipe_ratings
  for insert to authenticated
  with check (
    (select public.is_parent())
    and rated_by = (select public.my_member_id())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
    and exists (
      select 1 from public.members m
      where m.id = member_id and m.household_id = (select public.my_household_id())
    )
  );

create policy recipe_ratings_parent_update on public.recipe_ratings
  for update to authenticated
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
  )
  with check (rated_by = (select public.my_member_id()));

create policy recipe_ratings_parent_delete on public.recipe_ratings
  for delete to authenticated
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
  );

create policy pantry_staples_parent_all on public.pantry_staples
  for all to authenticated
  using (household_id = (select public.my_household_id()) and (select public.is_parent()))
  with check (household_id = (select public.my_household_id()) and (select public.is_parent()));

-- ---------------------------------------------------------------------------
-- save_recipe: creates or updates a recipe and replaces its ingredients in one
-- transaction. security invoker: runs with the caller's rights, so RLS applies.
--   p_recipe:      { id?, title, source_url, servings, time_minutes, steps[], tags[], status }
--   p_ingredients: [{ amount, unit, name, note, group_name }, …] in display order
-- ---------------------------------------------------------------------------

create function public.save_recipe(p_recipe jsonb, p_ingredients jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_recipe ->> 'id', '')::uuid;
  v_steps text[] := case
    when jsonb_typeof(p_recipe -> 'steps') = 'array'
      then array(select jsonb_array_elements_text(p_recipe -> 'steps'))
    else '{}'::text[]
  end;
  v_tags text[] := case
    when jsonb_typeof(p_recipe -> 'tags') = 'array'
      then array(select jsonb_array_elements_text(p_recipe -> 'tags'))
    else '{}'::text[]
  end;
begin
  if not public.is_parent() then
    raise exception 'Only parents can save recipes' using errcode = '42501';
  end if;

  if v_id is null then
    insert into public.recipes
      (household_id, title, source_url, servings, time_minutes, steps, tags, status, created_by)
    values (
      public.my_household_id(),
      trim(p_recipe ->> 'title'),
      nullif(trim(p_recipe ->> 'source_url'), ''),
      (p_recipe ->> 'servings')::integer,
      (p_recipe ->> 'time_minutes')::integer,
      v_steps,
      v_tags,
      coalesce(p_recipe ->> 'status', 'draft'),
      public.my_member_id()
    )
    returning id into v_id;
  else
    update public.recipes set
      title = trim(p_recipe ->> 'title'),
      source_url = nullif(trim(p_recipe ->> 'source_url'), ''),
      servings = (p_recipe ->> 'servings')::integer,
      time_minutes = (p_recipe ->> 'time_minutes')::integer,
      steps = v_steps,
      tags = v_tags,
      status = coalesce(p_recipe ->> 'status', status)
    where id = v_id;

    if not found then
      raise exception 'Recipe not found' using errcode = 'P0002';
    end if;

    delete from public.recipe_ingredients where recipe_id = v_id;
  end if;

  if jsonb_typeof(p_ingredients) = 'array' then
    insert into public.recipe_ingredients
      (recipe_id, position, amount, unit, name, note, group_name)
    select
      v_id,
      (i.ord - 1)::integer,
      (i.value ->> 'amount')::numeric,
      nullif(trim(i.value ->> 'unit'), ''),
      trim(i.value ->> 'name'),
      nullif(trim(i.value ->> 'note'), ''),
      nullif(trim(i.value ->> 'group_name'), '')
    from jsonb_array_elements(p_ingredients) with ordinality as i (value, ord);
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on table public.recipes from anon, authenticated;
revoke all on table public.recipe_ingredients from anon, authenticated;
revoke all on table public.recipe_ratings from anon, authenticated;
revoke all on table public.pantry_staples from anon, authenticated;

grant select, delete on table public.recipes to authenticated;
grant insert (household_id, title, source_url, servings, time_minutes, steps, tags, status, created_by)
  on table public.recipes to authenticated;
grant update (title, source_url, servings, time_minutes, steps, tags, image_path, status)
  on table public.recipes to authenticated;

grant select, insert, update, delete on table public.recipe_ingredients to authenticated;

grant select, delete on table public.recipe_ratings to authenticated;
grant insert (recipe_id, member_id, rating, rated_by) on table public.recipe_ratings to authenticated;
grant update (rating, rated_by) on table public.recipe_ratings to authenticated;

grant select, delete on table public.pantry_staples to authenticated;
grant insert (household_id, name) on table public.pantry_staples to authenticated;

grant all on table public.recipes to service_role;
grant all on table public.recipe_ingredients to service_role;
grant all on table public.recipe_ratings to service_role;
grant all on table public.pantry_staples to service_role;

revoke execute on function public.save_recipe(jsonb, jsonb) from public, anon;
grant execute on function public.save_recipe(jsonb, jsonb) to authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private bucket for recipe images, parents of the household only.
-- Object path: <household_id>/<recipe_id>.webp
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy recipe_images_parent_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select public.my_household_id())::text
    and (select public.is_parent())
  );

create policy recipe_images_parent_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select public.my_household_id())::text
    and (select public.is_parent())
  );

create policy recipe_images_parent_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select public.my_household_id())::text
    and (select public.is_parent())
  )
  with check (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select public.my_household_id())::text
    and (select public.is_parent())
  );

create policy recipe_images_parent_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select public.my_household_id())::text
    and (select public.is_parent())
  );
