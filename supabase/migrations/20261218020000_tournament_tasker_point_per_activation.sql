-- Christmas & New Year Tournament: Tasker points are awarded once per referred
-- Tasker when their activation payment is successfully verified. Task completion
-- is not a requirement for this tournament point.
create or replace function private.award_referral_championship_tasker_point(p_tasker_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  cfg private.referral_championship_config%rowtype;
  v_referrer uuid;
  v_activation_at timestamptz;
begin
  select * into cfg
  from private.referral_championship_config
  where id = true and status in ('scheduled','active');
  if not found then return; end if;

  select p.referred_by into v_referrer
  from public.profiles p
  where p.id = p_tasker_id
    and lower(coalesce(p.role,'')) = 'tasker'
    and p.referred_by is not null
    and p.referred_by <> p.id;
  if v_referrer is null then return; end if;

  select min(m.verified_at) into v_activation_at
  from public.membership_payments m
  where m.user_id = p_tasker_id
    and m.purpose = 'activation'
    and lower(coalesce(m.status,'')) = 'successful'
    and m.verified_at is not null;

  if v_activation_at is null
     or v_activation_at < cfg.starts_at
     or v_activation_at >= cfg.ends_at then
    return;
  end if;

  insert into private.referral_championship_points
    (tournament_key,category,referrer_id,referred_user_id,source_type,source_id,points,qualified_at)
  values
    (cfg.tournament_key,'tasker',v_referrer,p_tasker_id,'tasker_activation',p_tasker_id::text,1,v_activation_at)
  on conflict (tournament_key,category,source_type,source_id) do nothing;
end;
$function$;

-- Backfill referred Taskers whose successful activation occurred during the tournament.
select private.award_referral_championship_tasker_point(p.id)
from public.profiles p
where lower(coalesce(p.role,'')) = 'tasker'
  and p.referred_by is not null
  and exists (
    select 1
    from public.membership_payments m
    where m.user_id = p.id
      and m.purpose = 'activation'
      and lower(coalesce(m.status,'')) = 'successful'
      and m.verified_at is not null
  );
