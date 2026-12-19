create or replace function private.award_referral_championship_tasker_point(p_tasker_id uuid)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  cfg private.referral_championship_config%rowtype;
  v_referrer uuid;
  v_activation_at timestamptz;
begin
  select * into cfg from private.referral_championship_config
  where id = true and status in ('scheduled','active');
  if not found then return; end if;

  select p.referred_by into v_referrer
  from public.profiles p
  where p.id = p_tasker_id
    and lower(coalesce(p.role,'')) = 'tasker'
    and p.referred_by is not null
    and p.referred_by <> p.id;
  if v_referrer is null then return; end if;

  if not exists (
    select 1 from public.profiles referrer
    where referrer.id = v_referrer
      and lower(coalesce(referrer.role,'')) = 'tasker'
      and referrer.is_activated is true
  ) then return; end if;

  select min(m.verified_at) into v_activation_at
  from public.membership_payments m
  where m.user_id = p_tasker_id
    and m.purpose = 'activation'
    and lower(coalesce(m.status,'')) = 'successful'
    and m.verified_at is not null;

  if v_activation_at is null or v_activation_at < cfg.starts_at or v_activation_at >= cfg.ends_at then
    return;
  end if;

  insert into private.referral_championship_points
    (tournament_key,category,referrer_id,referred_user_id,source_type,source_id,points,qualified_at)
  values
    (cfg.tournament_key,'tasker',v_referrer,p_tasker_id,'tasker_activation',p_tasker_id::text,1,v_activation_at)
  on conflict (tournament_key,category,source_type,source_id) do nothing;
end;
$function$;

create or replace function private.award_referral_championship_poster_campaign_point(p_payment_id bigint)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  cfg private.referral_championship_config%rowtype;
  pay public.poster_payments%rowtype;
  task_row public.tasks%rowtype;
  v_referrer uuid;
begin
  select * into cfg from private.referral_championship_config
  where id = true and status in ('scheduled','active');
  if not found then return; end if;

  select * into pay from public.poster_payments where id = p_payment_id;
  if not found or pay.task_id is null then return; end if;

  if upper(coalesce(pay.status,'')) <> 'APPROVED'
     or lower(coalesce(pay.payment_status,'')) <> 'paid'
     or pay.verified_at is null
     or pay.verified_at < cfg.starts_at
     or pay.verified_at >= cfg.ends_at then return; end if;

  select * into task_row from public.tasks
  where id = pay.task_id and created_by = pay.poster_id;
  if not found or upper(coalesce(task_row.status,'')) = 'CANCELLED' then return; end if;

  select p.referred_by into v_referrer
  from public.profiles p
  where p.id = pay.poster_id
    and lower(coalesce(p.role,'')) = 'task_poster'
    and p.referred_by is not null
    and p.referred_by <> p.id;
  if v_referrer is null then return; end if;

  if not exists (
    select 1
    from public.profiles referrer
    where referrer.id = v_referrer
      and lower(coalesce(referrer.role,'')) in ('task_poster','poster')
      and exists (
        select 1
        from public.poster_payments own_payment
        join public.tasks own_task
          on own_task.id = own_payment.task_id
         and own_task.created_by = own_payment.poster_id
        where own_payment.poster_id = referrer.id
          and upper(coalesce(own_payment.status,'')) = 'APPROVED'
          and lower(coalesce(own_payment.payment_status,'')) = 'paid'
          and own_payment.verified_at is not null
          and upper(coalesce(own_task.status,'')) <> 'CANCELLED'
      )
  ) then return; end if;

  insert into private.referral_championship_points
    (tournament_key,category,referrer_id,referred_user_id,source_type,source_id,points,qualified_at)
  values
    (cfg.tournament_key,'poster',v_referrer,pay.poster_id,'poster_campaign',pay.task_id::text,1,pay.verified_at)
  on conflict (tournament_key,category,source_type,source_id) do nothing;
end;
$function$;

create or replace function private.award_referral_championship_vip_point()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  cfg private.referral_championship_config%rowtype;
  v_referrer uuid;
begin
  if lower(coalesce(new.purpose,'')) <> 'vip'
     or lower(coalesce(new.status,'')) not in ('successful','verified')
     or new.verified_at is null then return new; end if;

  select * into cfg from private.referral_championship_config
  where id = true and status in ('scheduled','active');

  if not found or new.verified_at < cfg.starts_at or new.verified_at >= cfg.ends_at then
    return new;
  end if;

  select p.vip_referred_by into v_referrer
  from public.profiles p
  where p.id = new.user_id
    and p.vip_referred_by is not null
    and p.vip_referred_by <> p.id;
  if v_referrer is null then return new; end if;

  if not exists (
    select 1 from public.profiles referrer
    where referrer.id = v_referrer
      and referrer.is_vip is true
      and referrer.vip_expires_at > now()
  ) then return new; end if;

  insert into private.referral_championship_points
    (tournament_key,category,referrer_id,referred_user_id,source_type,source_id,points,qualified_at)
  values
    (cfg.tournament_key,'vip',v_referrer,new.user_id,'vip_membership',new.id::text,5,new.verified_at)
  on conflict (tournament_key,category,source_type,source_id) do nothing;

  return new;
end;
$function$;
