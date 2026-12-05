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
   if coalesce(a.verification_details->>'proof_type','username')='username'
      and coalesce((a.verification_details->>'ocr_username_match')::boolean,false) is not true then
     raise exception 'PROFILE_USERNAME_OCR_NOT_CONFIRMED';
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
 update public.social_accounts set verification_status=case when p_approve then 'verified' else 'rejected' end,verified_at=case when p_approve then now_at else null end,ownership_verified_at=case when p_approve then now_at else null end,last_checked_at=now_at,reverify_required=false,verification_details=coalesce(verification_details,'{}'::jsonb)||jsonb_build_object('admin_reviewed_at',now_at,'admin_reason',left(coalesce(p_reason,''),500)),updated_at=now_at where id=p_account_id;
 insert into public.social_account_events(user_id,social_account_id,platform,event_type,old_identifier,new_identifier,details) values(a.user_id,a.id,a.platform,case when p_approve then 'admin_verified' else 'admin_rejected' end,a.normalized_identifier,a.normalized_identifier,jsonb_build_object('admin_id',auth.uid(),'reason',left(coalesce(p_reason,''),500)));
 return jsonb_build_object('success',true,'verification_status',case when p_approve then 'verified' else 'rejected' end);
end $function$
