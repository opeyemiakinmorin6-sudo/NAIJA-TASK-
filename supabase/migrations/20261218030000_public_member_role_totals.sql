-- Public aggregate counts only; never returns member-level profile data.
create or replace function public.get_public_member_role_totals()
returns table(tasker_accounts bigint, poster_accounts bigint)
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select
    count(*) filter (where lower(coalesce(p.role,'')) = 'tasker')::bigint,
    count(*) filter (where lower(coalesce(p.role,'')) = 'task_poster')::bigint
  from public.profiles p;
$function$;

revoke all on function public.get_public_member_role_totals() from public;
grant execute on function public.get_public_member_role_totals() to anon, authenticated;
