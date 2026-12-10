-- Keep task eligibility aligned with approved screenshot + exact OCR verification.
-- An auto-approved screenshot is valid when its stored OCR match and proof path exist.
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
    t.service_key,t.task_type,concat_ws(' ',t.title,t.description,t.task_link,t.post_link),t.task_kind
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
      select 1 from public.social_accounts sa
      where sa.user_id=new.user_id and sa.platform=required_platform
        and sa.verification_status='verified' and sa.ownership_verified_at is not null
        and sa.reverify_required=false
        and (
          lower(regexp_replace(btrim(coalesce(sa.normalized_identifier,sa.username,'')),'^@+',''))=v_submitted_normalized
          or lower(regexp_replace(btrim(coalesce(sa.username,'')),'^@+',''))=v_submitted_normalized
          or regexp_replace(lower(btrim(coalesce(sa.profile_url,''))), '/+$', '')=regexp_replace(v_submitted_normalized, '/+$', '')
        )
    ) into v_account_exists;
  else
    select exists (
      select 1 from public.social_accounts sa
      where sa.user_id=new.user_id and sa.platform=required_platform
        and sa.verification_status='verified' and sa.reverify_required=false
        and (
          lower(regexp_replace(btrim(coalesce(sa.normalized_identifier,sa.username,'')),'^@+',''))=v_submitted_normalized
          or lower(regexp_replace(btrim(coalesce(sa.username,'')),'^@+',''))=v_submitted_normalized
        )
        and (
          coalesce((sa.verification_details->>'social_ownership_proof')::boolean,false) is not true
          or (
            coalesce((sa.verification_details->>'profile_proof_verified')::boolean,false) is true
            and (
              lower(coalesce(sa.verification_details->'public_profile_check'->>'status','unknown'))='public'
              or (
                coalesce((sa.verification_details->>'profile_picture_auto_approved')::boolean,false) is true
                and coalesce((sa.verification_details->>'ocr_username_match')::boolean,false) is true
                and nullif(sa.verification_details->>'proof_path','') is not null
              )
              or (
                sa.ownership_verified_at is not null
                and sa.verification_details ? 'admin_reviewed_at'
                and lower(coalesce(sa.verification_details->'public_profile_check'->>'status','unknown')) in ('unknown','not_supported','not_checked')
              )
            )
          )
        )
        and not exists (
          select 1 from public.social_account_claim_requests cr
          where cr.account_id=sa.id and cr.status='pending'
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
