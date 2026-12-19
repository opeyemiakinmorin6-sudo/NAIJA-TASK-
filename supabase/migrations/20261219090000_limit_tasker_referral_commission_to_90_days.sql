-- Limit the existing 5% Tasker referral commission to the referred
-- Tasker's first 90 days after registration. The one-time bonus and Poster
-- first-deposit referral reward are unchanged.
CREATE OR REPLACE FUNCTION public.award_referral_task_commission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_referrer uuid;
  v_rate numeric;
  v_referred_joined_at timestamptz;
  v_amount numeric;
  v_before numeric;
  v_after numeric;
BEGIN
  IF upper(coalesce(NEW.type,'')) <> 'TASK_REWARD'
     OR upper(coalesce(NEW.status,'')) NOT IN ('APPROVED','COMPLETED','SUCCESS')
     OR coalesce(NEW.amount,0) <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT p.referred_by, p.created_at
    INTO v_referrer, v_referred_joined_at
  FROM public.profiles p
  WHERE p.id=NEW.user_id
    AND lower(coalesce(p.role,''))='tasker';

  IF v_referrer IS NULL OR v_referrer = NEW.user_id
     OR v_referred_joined_at IS NULL
     OR NEW.created_at >= v_referred_joined_at + interval '90 days' THEN
    RETURN NEW;
  END IF;

  SELECT referral_commission_percent INTO v_rate
  FROM public.platform_settings
  WHERE id=1 AND referrals_enabled=true
    AND lower(coalesce(referral_commission_duration,''))='90_days';

  IF coalesce(v_rate,0) <= 0 THEN
    RETURN NEW;
  END IF;

  v_amount := round(NEW.amount * v_rate / 100.0,2);
  IF v_amount <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.referral_reward_events
    (referrer_id,referred_user_id,event_type,source_reference,amount)
  VALUES
    (v_referrer,NEW.user_id,'TASK_COMMISSION',NEW.id::text,v_amount)
  ON CONFLICT(event_type,source_reference) DO NOTHING;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT balance INTO v_before
  FROM public.profiles WHERE id=v_referrer FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referrer wallet not found';
  END IF;

  v_after := coalesce(v_before,0)+v_amount;
  UPDATE public.profiles SET balance=v_after WHERE id=v_referrer;

  INSERT INTO public.wallet_transactions(user_id,type,amount,description,reference,status)
  VALUES(v_referrer,'REFERRAL_COMMISSION',v_amount,
         '5% commission from referred Tasker rewards (first 90 days)',
         'REF-TASK-'||NEW.id::text,'APPROVED');

  INSERT INTO public.wallet_ledger
    (user_id,amount,transaction_type,description,reference_id,balance_before,balance_after)
  VALUES(v_referrer,v_amount,'REFERRAL_COMMISSION',
         '5% commission from referred Tasker rewards (first 90 days)',
         'REF-TASK-'||NEW.id::text,v_before,v_after);

  INSERT INTO public.referrals(referrer_id,referred_user_id,reward,status)
  VALUES(v_referrer,NEW.user_id,v_amount,'active')
  ON CONFLICT(referrer_id,referred_user_id)
  DO UPDATE SET reward=public.referrals.reward+excluded.reward,status='active';

  RETURN NEW;
END;
$function$;

UPDATE public.platform_settings
SET referral_commission_duration='90_days',
    updated_at=now()
WHERE id=1;
