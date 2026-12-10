-- Admin-created tasks must not be held by automated risk thresholds.
-- Poster/tasker risk screening and server-side protections remain unchanged.
CREATE OR REPLACE FUNCTION public.assess_task_content_risk()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_text text;
  v_score integer := 0;
  v_reasons jsonb := '[]'::jsonb;
  v_critical boolean := false;
  v_is_admin_creator boolean := false;
  v_publish_allowed boolean := coalesce(current_setting('naija.allow_task_publish', true), '') = 'yes';
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users a
    WHERE a.user_id = NEW.created_by AND a.active IS TRUE
  ) INTO v_is_admin_creator;

  v_text := lower(concat_ws(' ', NEW.title, NEW.description, NEW.task_type, NEW.service_key,
    NEW.task_link, NEW.post_link, NEW.copy_text, NEW.required_proof,
    coalesce(NEW.business_details, '{}'::jsonb)::text,
    coalesce(NEW.requirements, '[]'::jsonb)::text));

  IF v_text ~ '(password|one[ -]?time[ -]?password|(^|[^a-z])otp([^a-z]|$)|(^|[^a-z])pin([^a-z]|$)|cvv|card number|bank login|internet banking|seed phrase|recovery phrase|private key|wallet phrase|remote access|anydesk|teamviewer)' THEN
    v_score := v_score + 100; v_critical := true;
    v_reasons := v_reasons || jsonb_build_array('Requests highly sensitive credentials or remote access');
  END IF;
  IF v_text ~ '(deposit to (start|unlock|earn)|pay (an )?(upfront )?(fee|deposit) to earn|guaranteed (profit|returns|income)|double your money|risk.free investment|send money to unlock|pay to withdraw|pay first to (work|earn|withdraw))' THEN
    v_score := v_score + 100; v_critical := true;
    v_reasons := v_reasons || jsonb_build_array('Contains advance-fee, guaranteed-return or pay-to-unlock language');
  END IF;
  IF char_length(btrim(coalesce(NEW.description, ''))) < 30 THEN
    v_score := v_score + 25; v_reasons := v_reasons || jsonb_build_array('Instructions are too short to explain the required action');
  END IF;
  IF lower(coalesce(NEW.task_kind, 'normal_task')) = 'normal_task'
     AND (coalesce(NEW.upload_required, false) = false OR lower(coalesce(NEW.proof_type, '')) NOT IN ('image','screenshot')) THEN
    v_score := v_score + 35; v_reasons := v_reasons || jsonb_build_array('Social task does not require screenshot evidence');
  END IF;
  IF lower(coalesce(NEW.task_kind, 'normal_task')) = 'normal_task'
     AND nullif(btrim(coalesce(NEW.required_proof, '')), '') IS NULL THEN
    v_score := v_score + 20; v_reasons := v_reasons || jsonb_build_array('Required proof instructions are missing');
  END IF;
  IF coalesce(NEW.task_link, '') ~* '^https?://(bit[.]ly|tinyurl[.]com|t[.]co|cutt[.]ly|rb[.]gy|is[.]gd|shorturl[.]at|rebrand[.]ly)(/|$)' THEN
    v_score := v_score + 30; v_reasons := v_reasons || jsonb_build_array('Target uses a shortened URL that hides its destination');
  END IF;
  IF coalesce(NEW.task_link, '') ~* '^http://' THEN
    v_score := v_score + 20; v_reasons := v_reasons || jsonb_build_array('Target link does not use HTTPS');
  END IF;
  IF coalesce(NEW.reward, 0) > 50 THEN
    v_score := v_score + 15; v_reasons := v_reasons || jsonb_build_array('Reward is above the routine-task screening threshold');
  END IF;
  IF coalesce(NEW.slots, 0) > 5000 THEN
    v_score := v_score + 10; v_reasons := v_reasons || jsonb_build_array('Unusually large task quantity');
  END IF;
  IF lower(coalesce(NEW.task_type, '')) IN ('social','youtube','instagram','facebook','tiktok','whatsapp','telegram')
     AND coalesce(NEW.task_link, '') = '' THEN
    v_score := v_score + 40; v_reasons := v_reasons || jsonb_build_array('Social task has no target profile or post link');
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.created_by = NEW.created_by AND t.id IS DISTINCT FROM NEW.id
      AND lower(regexp_replace(coalesce(t.title, ''), '[[:space:]]+', '', 'g')) =
          lower(regexp_replace(coalesce(NEW.title, ''), '[[:space:]]+', '', 'g'))
      AND coalesce(t.task_link, '') = coalesce(NEW.task_link, '')
      AND upper(coalesce(t.status, '')) NOT IN ('REJECTED','CANCELLED','DELETED')
  ) THEN
    v_score := v_score + 20; v_reasons := v_reasons || jsonb_build_array('Possible duplicate task from the same poster');
  END IF;

  NEW.risk_score := least(v_score, 100);
  NEW.risk_level := CASE WHEN v_critical OR v_score >= 60 THEN 'critical'
                         WHEN v_score >= 35 THEN 'high'
                         WHEN v_score >= 15 THEN 'medium' ELSE 'low' END;
  NEW.risk_reasons := v_reasons;
  NEW.risk_assessed_at := now();

  -- Admin-created tasks are exempt from automated risk holds.
  IF NOT v_is_admin_creator
     AND (v_critical OR v_score >= 35)
     AND upper(coalesce(NEW.status, '')) NOT IN ('REJECTED','CANCELLED','DELETED') THEN
    NEW.active := false;
    NEW.status := 'UNDER_REVIEW';
    NEW.moderation_status := 'PENDING_REVIEW';
  ELSIF NOT v_is_admin_creator AND NOT v_publish_allowed AND (
    upper(coalesce(NEW.status, '')) IN ('LIVE','ACTIVE','PUBLISHED','APPROVED','OPEN')
    OR upper(coalesce(NEW.moderation_status, '')) IN ('APPROVED','LIVE','PUBLISHED')
  ) THEN
    NEW.active := false;
    NEW.status := 'UNDER_REVIEW';
    NEW.moderation_status := 'PENDING_REVIEW';
  END IF;
  RETURN NEW;
END;
$function$;
