-- Kids' design: pixel-art profile pictures (public/avatars/<key>.svg) that a
-- child can choose for itself. Forward compatible: a new column; avatar_emoji
-- stays and is used when avatar is null.

alter table public.members
  add column avatar text check (avatar is null or avatar in (
    'fox', 'panda', 'frog', 'cat', 'dog', 'bunny', 'bear', 'lion', 'owl', 'penguin',
    'unicorn', 'dragon', 'robot', 'ghost', 'alien', 'dino', 'octopus', 'koala', 'bee', 'hedgehog'
  ));

-- Parents set avatars as before (insert/update of children and parents).
grant insert (avatar) on table public.members to authenticated;
grant update (avatar) on table public.members to authenticated;

-- Anyone signed in (children included) may change their OWN picture and colour,
-- and nothing else on their member row. Parents see the change right away.
create function public.set_my_avatar(p_avatar text, p_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.my_member_id() is null then
    raise exception 'Not a household member' using errcode = '42501';
  end if;
  update public.members
  set avatar = p_avatar, color = p_color
  where id = public.my_member_id();
end;
$$;

revoke execute on function public.set_my_avatar(text, text) from public, anon;
grant execute on function public.set_my_avatar(text, text) to authenticated;
