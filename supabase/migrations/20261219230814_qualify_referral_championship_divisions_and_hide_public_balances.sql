-- Keep the three championship divisions independent and require the member's
-- own division qualification before their referral score is shown publicly.
-- The public RPC keeps its existing return shape for compatibility, but never
-- exposes wallet/referral money amounts.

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
set search_path to 'pg_catalog', 'public', 'private'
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
    join public.profiles eligible on eligible.id = pts.referrer_id
    where pts.category = lower(p_category)
      and lower(p_category) in ('tasker','poster','vip')
      and (
        (
          lower(p_category) = 'tasker'
          and lower(coalesce(eligible.role,'')) = 'tasker'
          and eligible.is_activated is true
        )
        or
        (
          lower(p_category) = 'poster'
          and lower(coalesce(eligible.role,'')) in ('task_poster','poster')
          and exists (
            select 1
            from public.poster_payments pp
            join public.tasks t
              on t.id = pp.task_id
             and t.created_by = pp.poster_id
            where pp.poster_id = eligible.id
              and upper(coalesce(pp.status,'')) = 'APPROVED'
              and lower(coalesce(pp.payment_status,'')) = 'paid'
              and pp.verified_at is not null
              and upper(coalesce(t.status,'')) <> 'CANCELLED'
          )
        )
        or
        (
          lower(p_category) = 'vip'
          and eligible.is_vip is true
          and eligible.vip_expires_at > now()
        )
      )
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
    0::numeric as referral_balance
  from ranked r
  join public.profiles p on p.id = r.referrer_id
  order by r.board_rank
  limit greatest(1,least(coalesce(p_limit,10),50));
$function$;
