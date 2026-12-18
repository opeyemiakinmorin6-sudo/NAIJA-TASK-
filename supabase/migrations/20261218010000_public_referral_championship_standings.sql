-- Public, privacy-safe championship standings for the homepage.
-- Exposes only a masked display name, profile avatar URL, verified points,
-- and aggregate referral rewards for qualifying Tasker/Poster referrals.

create or replace function public.get_public_referral_championship_standings(
  p_category text,
  p_limit integer default 10
)
returns table(
  rank bigint,
  display_name text,
  avatar_url text,
  points bigint,
  referral_balance numeric
)
language sql
stable
security definer
set search_path = pg_catalog, public, private
as $function$
  with cfg as (
    select tournament_key
    from private.referral_championship_config
    where id = true
  ),
  scores as (
    select pts.referrer_id, sum(pts.points)::bigint as total_points
    from private.referral_championship_points pts
    join cfg on cfg.tournament_key = pts.tournament_key
    where pts.category = lower(p_category)
      and lower(p_category) in ('tasker','poster')
    group by pts.referrer_id
  ),
  ranked as (
    select s.referrer_id, s.total_points,
           row_number() over (order by s.total_points desc, s.referrer_id) as board_rank
    from scores s
  )
  select
    r.board_rank,
    case
      when nullif(btrim(p.full_name),'') is null then 'NAIJA TASK member'
      when position(' ' in btrim(p.full_name)) > 0
        then split_part(btrim(p.full_name),' ',1) || ' ' ||
             left(split_part(btrim(p.full_name),' ',array_length(string_to_array(btrim(p.full_name),' '),1)),1) || '.'
      else btrim(p.full_name)
    end as display_name,
    case when p.avatar_url ~* '^https?://' then p.avatar_url else null end as avatar_url,
    r.total_points,
    coalesce((
      select sum(e.amount)
      from public.referral_reward_events e
      join public.profiles referred on referred.id = e.referred_user_id
      where e.referrer_id = r.referrer_id
        and (
          (lower(p_category) = 'tasker' and lower(coalesce(referred.role,'')) = 'tasker')
          or
          (lower(p_category) = 'poster' and lower(coalesce(referred.role,'')) in ('task_poster','poster'))
        )
    ),0)::numeric as referral_balance
  from ranked r
  join public.profiles p on p.id = r.referrer_id
  order by r.board_rank
  limit greatest(1,least(coalesce(p_limit,10),50));
$function$;

revoke all on function public.get_public_referral_championship_standings(text, integer) from public;
grant execute on function public.get_public_referral_championship_standings(text, integer) to anon, authenticated;
