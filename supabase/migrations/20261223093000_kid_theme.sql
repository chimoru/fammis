-- Seasonal theme for the kids' screens, switched on and off by a parent in
-- Settings. Null = the normal look. Children read it with their household row;
-- the profile picker (nobody signed in) gets it from the kid-profiles function.
-- The existing households policies apply: everyone in the household can read,
-- only parents can update.

alter table public.households
  add column kid_theme text check (kid_theme is null or kid_theme in ('christmas'));

grant update (kid_theme) on table public.households to authenticated;
