-- Shopping list items remember which planned dinners they are for, so the list
-- can show it. A copy from when the list was created: later changes to the week
-- plan or the recipe do not change it. Null for own items and older lists.
--   used_in: [{ recipe_id, title, date, amount, unit }, …]
-- The existing policies on shopping_list_items apply (parents of the household).

alter table public.shopping_list_items
  add column used_in jsonb check (used_in is null or jsonb_typeof(used_in) = 'array');

-- create_shopping_list runs as the caller. No update: the copy never changes.
grant insert (used_in) on table public.shopping_list_items to authenticated;

-- Same as before, and also saves used_in when the item has it.
create or replace function public.create_shopping_list(p_week_start date, p_title text, p_items jsonb)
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
    insert into public.shopping_list_items (list_id, name, amount, unit, note, source, position, used_in)
    select
      v_id,
      trim(i.value ->> 'name'),
      (i.value ->> 'amount')::numeric,
      nullif(trim(i.value ->> 'unit'), ''),
      nullif(trim(i.value ->> 'note'), ''),
      'plan',
      (i.ord - 1)::integer,
      nullif(i.value -> 'used_in', 'null'::jsonb)
    from jsonb_array_elements(p_items) with ordinality as i (value, ord);
  end if;

  return v_id;
end;
$$;
