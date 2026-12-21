-- rls_auto_enable() is created by Supabase when "Enable RLS on new tables
-- automatically" is turned on. It is an event trigger function (fires on
-- ddl_command_end), owned by postgres. By default it is executable by PUBLIC,
-- which exposes it as /rest/v1/rpc/rls_auto_enable. Nobody needs to call it
-- directly, so remove that right. The event trigger itself keeps working.
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
