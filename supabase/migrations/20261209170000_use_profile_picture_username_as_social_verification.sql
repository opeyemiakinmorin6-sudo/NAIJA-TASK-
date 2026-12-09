-- Social username verification is based on the submitted profile screenshot and exact username OCR match.
CREATE OR REPLACE FUNCTION public.nt_enforce_verified_task_account()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare
  t record; required_platform text; v_proof jsonb; v_submitted_username text;
  v_submitted_normalized text; v_account_exists boolean := false; v_is_website boolean := false;
begin
  select id,service_key,task_type,title,description,task_kind,task_link,post_link into t
  from public.tasks where id = new.task_id;
  if not found then raise exception using errcode='23503', message='TASK_NOT_FOUND'; end if;
  required_platform := public.nt_required_account_platform(t.service_key,t.task_type,
    concat_ws(' ',t.title,t.description,t.task_link,t.post_link),t.task_kind);
  if required_platform is null then
    if lower(coalesce(t.task_type,'')) in ('social','social_task','social_media')
       and coalesce(t.task_kind,'') not like 'business_%' then
      raise exception using errcode='23514',
        message='SOCIAL_PLATFORM_UNCLEAR: This social task does not identify a supported platform. Contact NAIJA TASK support; your submission has not been accepted.';
    end if;
    return new;
  end if;
  begin v_proof := coalesce(new.proof,'')::jsonb;
  exception when others then v_proof := jsonb_build_object('text',coalesce(new.proof,'')); end;
  if jsonb_typeof(v_proof) is distinct from 'object' then v_proof := jsonb_build_object('text',coalesce(new.proof,'')); end if;
  v_submitted_username := btrim(coalesce(nullif(v_proof->>'username',''),v_proof->>'text',''));
  v_submitted_normalized := lower(regexp_replace(v_submitted_username,'^@+',''));
  v_is_website := required_platform in ('website','trustpilot','google_business','blog','online_store','forum');
  if v_is_website then v_submitted_normalized := regexp_replace(v_submitted_normalized,'/+$',''); end if;
  if v_submitted_normalized = '' then
    raise exception using errcode='23514',
      message='SOCIAL_USERNAME_REQUIRED: A verified account must be saved in your NAIJA TASK profile before submitting this task.';
  end if;
  if v_is_website then
    select exists (
      select 1 from public.social_accounts sa
      where sa.user_id=new.user_id and sa.platform=required_platform
        and sa.verification_status='verified' and sa.ownership_verified_at is not null
        and sa.reverify_required=false
        and (lower(regexp_replace(regexp_replace(btrim(coalesce(nullif(sa.normalized_identifier,''),sa.username,'')),'^@+',''),'/+$',''))=v_submitted_normalized
          or lower(regexp_replace(regexp_replace(btrim(coalesce(sa.username,'')),'^@+',''),'/+$',''))=v_submitted_normalized)
    ) into v_account_exists;
  else
    select exists (
      select 1 from public.social_accounts sa
      where sa.user_id=new.user_id and sa.platform=required_platform
        and sa.verification_status='verified' and sa.reverify_required=false
        and ((sa.verification_details->>'profile_proof_verified'='true'
          and sa.verification_details->>'ocr_username_match'='true'
          and nullif(sa.verification_details->>'proof_path','') is not null)
          or (sa.ownership_verified_at is not null
          and coalesce(sa.verification_details->'public_profile_check'->>'status','')='public'))
        and (lower(regexp_replace(btrim(coalesce(nullif(sa.normalized_identifier,''),sa.username,'')),'^@+',''))=v_submitted_normalized
          or lower(regexp_replace(btrim(coalesce(sa.username,'')),'^@+',''))=v_submitted_normalized)
        and not exists (select 1 from public.social_account_claim_requests cr
          where cr.account_id=sa.id and cr.status='pending')
    ) into v_account_exists;
  end if;
  if not v_account_exists then
    raise exception using errcode='42501',
      message='SOCIAL_USERNAME_MISMATCH: The saved username must match this task platform and have an approved profile screenshot with the exact username. Recheck your NAIJA TASK social account.';
  end if;
  return new;
end
$function$;

-- Restore only older records whose stored screenshot path and exact OCR match both exist.
WITH restored AS (
  UPDATE public.social_accounts
  SET verification_status='verified', verification_method='manual',
      verified_at=COALESCE(verified_at,now()), ownership_verified_at=NULL,
      reverify_required=false,
      verification_details=COALESCE(verification_details,'{}'::jsonb) ||
        jsonb_build_object('profile_proof_verified',true,
          'profile_proof_verified_at',COALESCE(verification_details->>'profile_proof_verified_at',now()::text),
          'profile_picture_auto_approved',true,
          'profile_picture_approved_at',COALESCE(verification_details->>'profile_picture_approved_at',now()::text),
          'review_method','profile_picture_username_ocr'),
      updated_at=now()
  WHERE verification_status='revoked' AND reverify_required=true
    AND NULLIF(verification_details->>'proof_path','') IS NOT NULL
    AND verification_details->>'ocr_username_match'='true'
  RETURNING id,user_id,platform,normalized_identifier,verification_details
)
INSERT INTO public.social_account_events
  (user_id,social_account_id,platform,event_type,old_identifier,new_identifier,details)
SELECT user_id,id,platform,'profile_picture_username_verification_restored',
  normalized_identifier,normalized_identifier,
  jsonb_build_object('reason','Restored to the requested username + profile screenshot verification method',
    'proof_path',verification_details->>'proof_path','ocr_username_match',true)
FROM restored;