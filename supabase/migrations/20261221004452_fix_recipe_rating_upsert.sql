-- Fix: saving a rating failed with "permission denied for table recipe_ratings".
-- supabase-js upsert() becomes INSERT ... ON CONFLICT DO UPDATE SET <every sent
-- column>, including recipe_id and member_id, which had no UPDATE grant.
--
-- Allow updating those columns, and make the update policy check the new row as
-- strictly as the insert policy, so a rating can never be moved to another
-- household's recipe or member.

grant update (recipe_id, member_id) on table public.recipe_ratings to authenticated;

alter policy recipe_ratings_parent_update on public.recipe_ratings
  using (
    (select public.is_parent())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and r.household_id = (select public.my_household_id())
    )
  )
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
