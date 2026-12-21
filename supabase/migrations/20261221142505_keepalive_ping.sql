-- Phase 8: public health check for the keepalive workflow (PLAN.md 7.10).
-- Free Supabase projects pause after about a week without activity; a GitHub
-- Action calls this twice a week. It reads nothing and returns true.

create function public.ping()
returns boolean
language sql
stable
set search_path = ''
as $$
  select true
$$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated, service_role;
