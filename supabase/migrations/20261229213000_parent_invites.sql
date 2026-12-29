-- Adults who are invited but have not joined yet, for Settings → Family.

-- Pending = the person has not opened the invite link yet (email not confirmed), or the
-- account behind the member row is gone (email is null then). Parents only.
create function public.list_parent_invites()
returns table (member_id uuid, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, u.email::text
  from public.members m
  left join auth.users u on u.id = m.user_id
  where m.household_id = public.my_household_id()
    and m.role = 'parent'
    and u.email_confirmed_at is null
    and public.is_parent()
$$;

revoke execute on function public.list_parent_invites() from public, anon;
grant execute on function public.list_parent_invites() to authenticated;
