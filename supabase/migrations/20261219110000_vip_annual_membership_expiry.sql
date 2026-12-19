-- Annual renewable VIP membership.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS vip_expires_at timestamptz;

UPDATE public.platform_settings
SET vip_price = 5500,
    updated_at = now()
WHERE id = 1;

COMMENT ON COLUMN public.profiles.vip_expires_at IS
  'End timestamp for the current annual VIP membership; renewal extends from the later of now or the existing expiry.';

-- Grandfather existing active VIP members with 12 months from the transition.
UPDATE public.profiles
SET vip_expires_at = now() + interval '365 days'
WHERE is_vip = true AND vip_expires_at IS NULL;

CREATE INDEX IF NOT EXISTS profiles_vip_expires_at_idx
ON public.profiles (vip_expires_at)
WHERE is_vip = true;

DO $$
DECLARE existing_job bigint;
BEGIN
  SELECT jobid INTO existing_job
  FROM cron.job
  WHERE jobname = 'naija-task-expire-vip-memberships'
  LIMIT 1;

  IF existing_job IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job);
  END IF;

  PERFORM cron.schedule(
    'naija-task-expire-vip-memberships',
    '*/5 * * * *',
    $job$UPDATE public.profiles
        SET is_vip = false
        WHERE is_vip = true
          AND vip_expires_at IS NOT NULL
          AND vip_expires_at <= now();$job$
  );
END $$;
