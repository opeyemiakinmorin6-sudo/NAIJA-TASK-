-- Prevent task approval/payout when the Tasker's linked social profile has not been independently confirmed as public and identity-matched.
-- OCR username matching alone is not proof that the public profile is accessible.

CREATE OR REPLACE FUNCTION public.admin_approve_task_submission(submission_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  s public.task_submissions%rowtype;
  t public.tasks%rowtype;
  v_reward numeric;
  v_limit integer;
  v_done integer;
  v_is_admin boolean := false;
  v_is_owner boolean := false;
  v_proof jsonb := '{}'::jsonb;
  v_photo_required boolean := false;
  v_fingerprint_required_after timestamptz;
  v_target_fingerprint text;
  v_escrow_id uuid;
  v_risk_reasons jsonb := '[]'::jsonb;
  v_payout_count integer := 0;
  v_escrow_status text;
  v_platform text;
  v_profile_ok boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Please sign in before reviewing this task.';
  end if;

  select exists(select 1 from public.admin_users a
                where a.user_id=auth.uid() and a.active is true)
    into v_is_admin;

  select exists(
    select 1 from public.task_submissions x
    join public.tasks y on y.id=x.task_id
    join public.profiles p on p.id=auth.uid()
    where x.id=submission_id and y.created_by=auth.uid()
      and lower(coalesce(p.role,'')) IN ('task_poster','poster')
  ) into v_is_owner;

  if not v_is_admin and not v_is_owner then
    return jsonb_build_object('success',false,
      'message','Only the owner of this task or an active administrator can approve this submission.');
  end if;

  select * into s from public.task_submissions
  where id=submission_id for update;

  if not found then
    return jsonb_build_object('success',false,'message','Task submission not found.');
  end if;

  if upper(coalesce(s.status,'')) in ('APPROVED','COMPLETED','SUCCESS') then
    return jsonb_build_object('success',false,'already_processed',true,
      'message','This submission has already been approved.');
  end if;

  if upper(coalesce(s.status,'')) not in ('PENDING','SUBMITTED','UNDER_REVIEW') then
    return jsonb_build_object('success',false,
      'message','This submission cannot be approved in its current status.');
  end if;

  if v_is_owner and exists(
    select 1 from public.poster_submission_feedback f where f.submission_id=s.id
  ) then
    return jsonb_build_object('success',false,'already_reviewed',true,
      'message','You have already reviewed this submission. Contact support if a correction is needed.');
  end if;

  if v_is_owner and upper(coalesce(s.status,''))='UNDER_REVIEW' then
    return jsonb_build_object('success',false,
      'message','This submission is under administrator review. The support team will decide it.');
  end if;

  select * into t from public.tasks where id=s.task_id for update;
  if not found then
    return jsonb_build_object('success',false,'message','The associated task was not found.');
  end if;


  -- Fail closed for social tasks unless the Tasker's linked account has
  -- a current, accessible public profile and independently confirmed identity.
  IF lower(coalesce(t.task_type,'')) = 'social' THEN
    v_platform := CASE
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'instagram\\.com' THEN 'instagram'
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'tiktok\\.com' THEN 'tiktok'
      WHEN coalesce(t.task_link,t.post_link,'') ~* '(youtube\\.com|youtu\\.be)' THEN 'youtube'
      WHEN coalesce(t.task_link,t.post_link,'') ~* '(x\\.com|twitter\\.com)' THEN 'x'
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'facebook\\.com' THEN 'facebook'
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'threads\\.net' THEN 'threads'
      WHEN coalesce(t.task_link,t.post_link,'') ~* '(t\\.me|telegram\\.me)' THEN 'telegram'
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'whatsapp\\.com' THEN 'whatsapp'
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'spotify\\.com' THEN 'spotify'
      WHEN coalesce(t.task_link,t.post_link,'') ~* 'linkedin\\.com' THEN 'linkedin'
      ELSE NULL
    END;

    IF v_platform IS NULL THEN
      RETURN jsonb_build_object(
        'success',false,
        'profile_access_required',true,
        'requires_admin_review',true,
        'message','The task link platform could not be identified. Keep this submission pending for manual verification.'
      );
    ELSE
      SELECT EXISTS (
        SELECT 1
        FROM public.social_accounts sa
        WHERE sa.user_id = s.user_id
          AND lower(sa.platform) = v_platform
          AND lower(coalesce(sa.verification_status,'')) = 'verified'
          AND coalesce(sa.reverify_required,false) = false
          AND lower(coalesce(sa.verification_details->'public_profile_check'->>'status','')) = 'public'
          AND coalesce((sa.verification_details->>'profile_identity_match_confirmed')::boolean,false) = true
      ) INTO v_profile_ok;

      IF NOT v_profile_ok THEN
        RETURN jsonb_build_object(
          'success',false,
          'profile_access_required',true,
          'requires_admin_review',true,
          'message','Profile access and identity have not been confirmed for this platform. Keep this submission pending; do not approve or pay it.'
        );
      END IF;
    END IF;
  END IF;

  if nullif(btrim(coalesce(s.proof,'')),'') is null then
    return jsonb_build_object('success',false,'message','Proof is missing. This submission cannot be approved.');
  end if;

  begin
    v_proof := s.proof::jsonb;
  exception when others then
    v_proof := jsonb_build_object('text',s.proof);
  end;

  v_photo_required :=
    coalesce(t.upload_required,false)
    or lower(coalesce(t.proof_type,'')) ~ '(photo|image|screenshot)'
    or lower(coalesce(t.required_proof,'')) ~ '(photo|image|screenshot)'
    or lower(coalesce(t.requirements::text,'')) ~ '(photo|image|screenshot)';

  if v_photo_required and not (
    nullif(btrim(coalesce(v_proof->>'photo_url','')),'') is not null
    or nullif(btrim(coalesce(v_proof->>'image_url','')),'') is not null
    or nullif(btrim(coalesce(v_proof->>'screenshot_url','')),'') is not null
    or nullif(btrim(coalesce(v_proof->>'photo_path','')),'') is not null
    or nullif(btrim(coalesce(v_proof->>'image_path','')),'') is not null
    or nullif(btrim(coalesce(v_proof->>'screenshot_path','')),'') is not null
  ) then
    return jsonb_build_object('success',false,
      'message','A screenshot/photo is required by this task. No image evidence was attached.');
  end if;

  -- A confirmed ban is a hard stop. A restriction, weak trust history, or
  -- unresolved high-severity signal requires an administrator to review.
  if exists(select 1 from public.user_security_status us
            where us.user_id=s.user_id and coalesce(us.is_banned,false)) then
    return jsonb_build_object('success',false,'risk_flagged',true,
      'message','This account is currently banned from task payouts. An administrator must resolve the account restriction first.');
  end if;

  if exists(select 1 from public.user_security_status us
            where us.user_id=s.user_id
              and (coalesce(us.is_restricted,false) or coalesce(us.is_suspended,false))) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('active_account_restriction');
  end if;

  if exists(select 1 from public.user_trust_scores ts
            where ts.user_id=s.user_id and ts.score < 30) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('low_trust_score');
  end if;

  if exists(select 1 from public.task_verification_jobs j
            where j.submission_id=s.id
              and lower(coalesce(j.status,'')) in ('processing','failed','inconclusive','manual_review')) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('unresolved_verification_job');
  end if;

  if exists(select 1 from public.security_events se
            where se.user_id=s.user_id
              and lower(coalesce(se.severity,'')) in ('high','critical')
              and lower(coalesce(se.status,'')) not in ('resolved','dismissed','closed')) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('unresolved_high_severity_security_event');
  end if;


  if exists (
    select 1 from private.user_device_signals ds
    where ds.user_id=s.user_id
      and ds.risk_level in ('medium','high')
      and ds.last_seen_at >= now() - interval '30 days'
  ) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('shared_device_or_ip_signal');
  end if;

  if exists (
    select 1 from public.task_submission_review_flags rf
    where rf.submission_id=s.id and rf.status='pending'
  ) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('pending_security_review_flag');
  end if;

  select require_server_fingerprint_after
    into v_fingerprint_required_after
  from private.task_fraud_guard_config where id=true;
  if v_photo_required
     and v_fingerprint_required_after is not null
     and s.created_at >= v_fingerprint_required_after
     and not exists (
       select 1 from private.task_evidence_fingerprints ef
       where ef.submission_id=s.id
     ) then
    v_risk_reasons := v_risk_reasons || jsonb_build_array('server_evidence_fingerprint_missing');
  end if;

  if jsonb_array_length(v_risk_reasons)>0 and not v_is_admin then
    return jsonb_build_object('success',false,'risk_flagged',true,
      'requires_admin_review',true,'risk_reasons',v_risk_reasons,
      'message','This submission needs an administrator review before approval. The tasker is not automatically penalized.');
  end if;

  v_target_fingerprint :=
    lower(btrim(coalesce(t.task_type,''))) || '|' ||
    lower(regexp_replace(btrim(coalesce(t.title,'')), '\s+', ' ', 'g')) || '|' ||
    lower(regexp_replace(split_part(btrim(coalesce(nullif(t.task_link,''),nullif(t.post_link,''),'')),'?',1),'/+$','','g'));

  perform pg_advisory_xact_lock(hashtextextended(s.user_id::text||'|'||v_target_fingerprint,0));

  if exists (
    select 1 from public.task_submissions old_s
    join public.tasks old_t on old_t.id=old_s.task_id
    where old_s.user_id=s.user_id and old_s.task_id<>s.task_id
      and lower(btrim(coalesce(old_t.task_type,'')))=lower(btrim(coalesce(t.task_type,'')))
      and lower(regexp_replace(btrim(coalesce(old_t.title,'')), '\s+', ' ', 'g'))=
          lower(regexp_replace(btrim(coalesce(t.title,'')), '\s+', ' ', 'g'))
      and lower(regexp_replace(split_part(btrim(coalesce(nullif(old_t.task_link,''),nullif(old_t.post_link,''),'')),'?',1),'/+$','','g'))=
          lower(regexp_replace(split_part(btrim(coalesce(nullif(t.task_link,''),nullif(t.post_link,''),'')),'?',1),'/+$','','g'))
      and (upper(coalesce(old_s.status,'')) in ('APPROVED','COMPLETED','SUCCESS')
           or old_s.created_at<s.created_at
           or (old_s.created_at=s.created_at and old_s.id<s.id))
  ) then
    return jsonb_build_object('success',false,'already_processed',true,
      'message','This tasker already submitted the same action for this target. Only one reward is allowed.');
  end if;

  if lower(coalesce(t.payment_status,'')) in ('payment_required','unpaid','pending','failed')
     or coalesce(t.funded_amount,0)<coalesce(t.total_funding_required,0) then
    return jsonb_build_object('success',false,'message','Task funding must be completed before approval.');
  end if;

  v_reward := coalesce(nullif(t.reward_per_worker,0),nullif(t.reward,0),0);
  if v_reward<=0 then
    return jsonb_build_object('success',false,'message','This task has no valid worker reward.');
  end if;

  v_limit := case when exists(
    select 1 from public.admin_users a where a.user_id=t.created_by and coalesce(a.active,true)=true
  ) then nullif(t.max_total_completions,0) else t.slots end;

  if v_limit is not null then
    select count(*) into v_done from public.task_completions where task_id=s.task_id;
    if v_done>=v_limit then
      return jsonb_build_object('success',false,'message','This task has no remaining slots.');
    end if;
  end if;

  if exists(select 1 from public.task_completions c where c.task_id=s.task_id and c.user_id=s.user_id)
     or exists(select 1 from public.wallet_transactions w
               where w.reference=s.id::text and upper(coalesce(w.type,''))='TASK_REWARD') then
    return jsonb_build_object('success',false,'already_processed',true,
      'message','A completion or reward record already exists for this submission.');
  end if;

  insert into public.task_escrow_records
    (submission_id,task_id,poster_id,tasker_id,amount,status,funded_at,hold_until,metadata)
  values
    (s.id,s.task_id,t.created_by,s.user_id,v_reward,'held',now(),now(),
     jsonb_build_object(
       'approval_source',case when v_is_admin then 'admin' else 'poster' end,
       'approved_by',auth.uid(),
       'risk_review_required',jsonb_array_length(v_risk_reasons)>0,
       'risk_reasons',v_risk_reasons,
       'risk_review_cleared_by',case when jsonb_array_length(v_risk_reasons)>0 and v_is_admin then auth.uid() else null end,
       'risk_review_cleared_at',case when jsonb_array_length(v_risk_reasons)>0 and v_is_admin then now() else null end
     ))
  returning id into v_escrow_id;

  insert into public.task_completions(task_id,user_id,proof,status,reward,created_at)
  values(s.task_id,s.user_id,s.proof,'APPROVED',v_reward,now());

  insert into public.wallet_transactions(user_id,type,amount,description,reference,status)
  values(s.user_id,'TASK_REWARD',v_reward,
    'Task approved. Reward is being released after the approval checks.',
    s.id::text,'HELD');

  update public.task_submissions
  set status='APPROVED',reviewed_by=auth.uid(),reviewed_at=now(),rejection_reason=null
  where id=s.id;

  if v_is_owner then
    insert into public.poster_submission_feedback(submission_id,task_id,poster_id,decision,message)
    values(s.id,s.task_id,auth.uid(),'POSTER_APPROVED',
      'Poster confirmed the submitted work. The reward is released when no active risk hold applies.');
  end if;

  -- Process immediately. The processor still checks for active fraud signals,
  -- open disputes, banned accounts, and unresolved verification jobs.
  v_payout_count := public.process_due_task_escrow_releases(500);

  select status into v_escrow_status from public.task_escrow_records where id=v_escrow_id;

  if v_escrow_status='released' then
    insert into public.notifications(user_id,title,message,type,is_read)
    values(s.user_id,'Task approved and paid',
      'Your task was approved and the reward is now available in your wallet.',
      'task_approved',false);
    return jsonb_build_object('success',true,'submission_id',s.id,'reward',v_reward,
      'escrow_id',v_escrow_id,'payout_status','RELEASED','hold_hours',0,
      'message','Task approved. Your reward is now available.');
  end if;

  insert into public.notifications(user_id,title,message,type,is_read)
  values(s.user_id,'Task approved - review required',
    'Your task was approved, but a security or verification check needs further review before the reward can be released.',
    'task_approved',false);

  return jsonb_build_object('success',true,'submission_id',s.id,'reward',v_reward,
    'escrow_id',v_escrow_id,'payout_status','HELD','hold_hours',null,
    'risk_review_required',jsonb_array_length(v_risk_reasons)>0,
    'message','Task approved. The reward is protected while the flagged issue is reviewed.');
end;
$function$

