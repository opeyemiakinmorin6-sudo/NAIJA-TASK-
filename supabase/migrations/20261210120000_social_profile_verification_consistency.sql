-- Reproducible source for the profile-verification approval and task-submission guards.
-- Applied to the Supabase project on 2026-12-10.

CREATE OR REPLACE FUNCTION public.admin_review_social_account(p_account_id uuid, p_approve boolean, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
 a public.social_accounts%rowtype;
 cr public.social_account_claim_requests%rowtype;
 has_claim boolean := false;
 now_at timestamptz := now();
 target_user uuid;
 proof_path text;
 has_social_picture boolean := false;
begin
 if not exists(select 1 from public.admin_users au where au.user_id=auth.uid() and au.active=true) then
   raise exception 'ADMIN_ONLY' using errcode='42501';
 end if;
 select * into a from public.social_accounts where id=p_account_id for update;
 if not found then raise exception 'ACCOUNT_NOT_FOUND'; end if;
 if a.verification_status<>'pending' or a.reverify_required then raise exception 'ACCOUNT_NOT_PENDING'; end if;
 select * into cr from public.social_account_claim_requests where account_id=a.id and status='pending' order by created_at desc limit 1 for update;
 has_claim := found;
 if has_claim then
   if not exists(select 1 from public.social_verification_challenges ch where ch.id=cr.challenge_id and ch.user_id=cr.claimant_user_id and ch.platform=cr.platform and ch.expected_username=cr.normalized_identifier and ch.expires_at>now_at and ch.consumed_at is null and ch.verified_at is null) then
     raise exception 'CLAIM_CHALLENGE_EXPIRED';
   end if;
   if p_approve then
     target_user:=cr.claimant_user_id;
     update public.social_accounts set user_id=target_user,verification_status='verified',verified_at=now_at,ownership_verified_at=now_at,last_checked_at=now_at,reverify_required=false,verification_details=coalesce(verification_details,'{}'::jsonb)||jsonb_build_object('ownership_recovered_by_admin',true,'admin_reviewed_at',now_at,'admin_reason',left(coalesce(p_reason,''),500)),updated_at=now_at where id=a.id;
     update public.social_verification_challenges set verified_at=now_at,consumed_at=now_at where id=cr.challenge_id and user_id=target_user;
     update public.social_verification_challenges set consumed_at=now_at where user_id=a.user_id and platform=a.platform and expected_username=a.normalized_identifier and consumed_at is null;
     update public.social_account_claim_requests set status='approved',review_reason=left(coalesce(p_reason,''),500),reviewed_by=auth.uid(),reviewed_at=now_at where id=cr.id;
     insert into public.social_account_events(user_id,social_account_id,platform,event_type,old_identifier,new_identifier,details) values(target_user,a.id,a.platform,'ownership_claimed_after_admin_review',a.normalized_identifier,a.normalized_identifier,jsonb_build_object('previous_owner_id',a.user_id,'admin_id',auth.uid(),'reason',left(coalesce(p_reason,''),500)));
     return jsonb_build_object('success',true,'verification_status','verified','ownership_transferred',true);
   else
     update public.social_verification_challenges set consumed_at=now_at where id=cr.challenge_id and user_id=cr.claimant_user_id;
     update public.social_account_claim_requests set status='rejected',review_reason=left(coalesce(p_reason,''),500),reviewed_by=auth.uid(),reviewed_at=now_at where id=cr.id;
     insert into public.social_account_events(user_id,social_account_id,platform,event_type,details) values(cr.claimant_user_id,a.id,a.platform,'ownership_claim_rejected',jsonb_build_object('admin_id',auth.uid(),'reason',left(coalesce(p_reason,''),500)));
     return jsonb_build_object('success',true,'verification_status','pending','ownership_transferred',false);
   end if;
 end if;
 if coalesce((a.verification_details->>'social_ownership_proof')::boolean,false) is true then
   proof_path:=a.verification_details->>'proof_path';
   if proof_path is null or not exists(select 1 from storage.objects o where o.bucket_id='task-proofs' and o.name=proof_path and coalesce(o.metadata->>'mimetype','') like 'image/%') then
     raise exception 'PROFILE_PICTURE_PROOF_REQUIRED';
   end if;
   if coalesce((a.verification_details->>'ocr_username_match')::boolean,false) is not true then
     raise exception 'PROFILE_USERNAME_OCR_NOT_CONFIRMED';
   end if;
   has_social_picture := a.platform <> 'website';
   if p_approve and has_social_picture and lower(coalesce(a.verification_details->'public_profile_check'->>'status','unknown')) in ('private','unavailable','suspended','changed') then
     raise exception 'PROFILE_NOT_ELIGIBLE: This profile is private, unavailable, suspended or has changed. Correct the account details before approval.';
   end if;
   if a.platform='website' and coalesce(a.verification_details->>'submitted_gmail','') !~* '^[a-z0-9._%+-]+@gmail[.]com$' then
     raise exception 'GMAIL_ADDRESS_REQUIRED';
   end if;
 elsif a.platform='website' and a.verification_method='email_otp' then
   if coalesce((a.verification_details->>'gmail_verified')::boolean,false) is not true then raise exception 'GMAIL_VERIFICATION_REQUIRED'; end if;
 else
   if not exists(select 1 from public.social_verification_challenges c where c.user_id=a.user_id and c.platform=a.platform and c.expected_username=a.normalized_identifier and c.challenge_token is not null and c.expires_at>now_at) then
     raise exception 'ACTIVE_OWNERSHIP_CHALLENGE_REQUIRED';
   end if;
 end if;
 update public.social_accounts
 set verification_status=case when p_approve then 'verified' else 'rejected' end,
     verified_at=case when p_approve then now_at else null end,
     ownership_verified_at=case when p_approve then now_at else null end,
     last_checked_at=now_at,
     reverify_required=false,
     verification_details=coalesce(verification_details,'{}'::jsonb)||jsonb_build_object(
       'admin_reviewed_at',now_at,
       'admin_reason',left(coalesce(p_reason,''),500),
       'profile_proof_verified',case when has_social_picture then p_approve else coalesce((verification_details->>'profile_proof_verified')::boolean,false) end,
       'profile_picture_auto_approved',false,
       'profile_picture_admin_approved',case when has_social_picture then p_approve else false end
     ),
     updated_at=now_at
 where id=p_account_id;
 insert into public.social_account_events(user_id,social_account_id,platform,event_type,old_identifier,new_identifier,details)
 values(a.user_id,a.id,a.platform,case when p_approve then 'admin_verified' else 'admin_rejected' end,a.normalized_identifier,a.normalized_identifier,jsonb_build_object('admin_id',auth.uid(),'reason',left(coalesce(p_reason,''),500),'profile_picture_admin_approved',has_social_picture and p_approve));
 return jsonb_build_object('success',true,'verification_status',case when p_approve then 'verified' else 'rejected' end);
end $function$;

CREATE OR REPLACE FUNCTION public.nt_enforce_verified_task_account()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t record;
  required_platform text;
  v_proof jsonb;
  v_submitted_username text;
  v_submitted_normalized text;
  v_account_exists boolean := false;
  v_is_website boolean := false;
begin
  select id,service_key,task_type,title,description,task_kind,task_link,post_link
    into t
  from public.tasks
  where id = new.task_id;

  if not found then
    raise exception using errcode='23503', message='TASK_NOT_FOUND';
  end if;

  required_platform := public.nt_required_account_platform(
    t.service_key,
    t.task_type,
    concat_ws(' ',t.title,t.description,t.task_link,t.post_link),
    t.task_kind
  );

  if required_platform is null then
    if lower(coalesce(t.task_type,'')) in ('social','social_task','social_media')
       and coalesce(t.task_kind,'') not like 'business_%' then
      raise exception using errcode='23514',
        message='SOCIAL_PLATFORM_UNCLEAR: This social task does not identify a supported platform. Contact NAIJA TASK support; your submission has not been accepted.';
    end if;
    return new;
  end if;

  begin
    v_proof := coalesce(new.proof,'')::jsonb;
  exception when others then
    v_proof := jsonb_build_object('text',coalesce(new.proof,''));
  end;

  if jsonb_typeof(v_proof) is distinct from 'object' then
    v_proof := jsonb_build_object('text',coalesce(new.proof,''));
  end if;

  v_submitted_username := btrim(coalesce(v_proof->>'text',''));
  v_submitted_normalized := lower(regexp_replace(v_submitted_username,'^@+',''));

  if v_submitted_normalized = '' then
    raise exception using errcode='23514',
      message='SOCIAL_USERNAME_REQUIRED: Enter the username of the account you used for this task.';
  end if;

  v_is_website := required_platform in ('website','trustpilot','google_business','blog','online_store','forum');

  if v_is_website then
    select exists (
      select 1
      from public.social_accounts sa
      where sa.user_id = new.user_id
        and sa.platform = required_platform
        and sa.verification_status = 'verified'
        and sa.ownership_verified_at is not null
        and sa.reverify_required = false
        and (
          lower(regexp_replace(btrim(coalesce(sa.normalized_identifier,sa.username,'')),'^@+','')) = v_submitted_normalized
          or lower(regexp_replace(btrim(coalesce(sa.username,'')),'^@+','')) = v_submitted_normalized
          or regexp_replace(lower(btrim(coalesce(sa.profile_url,''))), '/+$', '') = regexp_replace(v_submitted_normalized, '/+$', '')
        )
    ) into v_account_exists;
  else
    select exists (
      select 1
      from public.social_accounts sa
      where sa.user_id = new.user_id
        and sa.platform = required_platform
        and sa.verification_status = 'verified'
        and sa.reverify_required = false
        and (
          lower(regexp_replace(btrim(coalesce(sa.normalized_identifier,sa.username,'')),'^@+','')) = v_submitted_normalized
          or lower(regexp_replace(btrim(coalesce(sa.username,'')),'^@+','')) = v_submitted_normalized
        )
        and (
          coalesce((sa.verification_details->>'social_ownership_proof')::boolean,false) is not true
          or (
            coalesce((sa.verification_details->>'profile_proof_verified')::boolean,false) is true
            and (
              lower(coalesce(sa.verification_details->'public_profile_check'->>'status','unknown')) = 'public'
              or (
                sa.ownership_verified_at is not null
                and sa.verification_details ? 'admin_reviewed_at'
                and lower(coalesce(sa.verification_details->'public_profile_check'->>'status','unknown')) in ('unknown','not_supported')
              )
            )
          )
        )
        and not exists (
          select 1
          from public.social_account_claim_requests cr
          where cr.account_id = sa.id
            and cr.status = 'pending'
        )
    ) into v_account_exists;
  end if;

  if not v_account_exists then
    if v_is_website then
      raise exception using errcode='42501',
        message='SOCIAL_USERNAME_MISMATCH: The website or business profile must be independently verified and match the account saved in your NAIJA TASK profile.';
    else
      raise exception using errcode='42501',
        message='SOCIAL_USERNAME_MISMATCH: Save the exact social username in your NAIJA TASK profile and complete its screenshot and profile checks before submitting. Usernames that are not registered and verified to your account are rejected.';
    end if;
  end if;

  return new;
end
$function$;
