create or replace function public.enforce_verified_social_account_for_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_platform text;
begin
  if upper(coalesce(new.status,'')) not in ('APPROVED','COMPLETED','SUCCESS') then
    return new;
  end if;

  v_platform := public.task_required_social_platform(new.task_id);
  if v_platform is null then
    return new;
  end if;
  if v_platform = 'unresolved' then
    raise exception 'Payout blocked: this social task platform could not be identified safely. Contact support to correct the task platform.';
  end if;

  if not exists (
    select 1
    from public.social_accounts sa
    where sa.user_id = new.user_id
      and sa.platform = v_platform
      and lower(coalesce(sa.verification_status,'')) = 'verified'
      and coalesce(sa.reverify_required,false) = false
      and (
        sa.ownership_verified_at is not null
        or (
          coalesce((sa.verification_details->>'social_ownership_proof')::boolean,false) is true
          and coalesce((sa.verification_details->>'profile_proof_verified')::boolean,false) is true
          and coalesce((sa.verification_details->>'ocr_username_match')::boolean,false) is true
          and coalesce((sa.verification_details->>'profile_picture_auto_approved')::boolean,false) is true
          and nullif(sa.verification_details->>'proof_path','') is not null
          and exists (
            select 1
            from storage.objects o
            where o.bucket_id = 'task-proofs'
              and o.name = sa.verification_details->>'proof_path'
              and coalesce(o.metadata->>'mimetype','') like 'image/%'
          )
        )
      )
      and (
        coalesce(sa.verification_details->'public_profile_check'->>'status','') = 'not_supported'
        or coalesce(
          nullif(sa.verification_details->>'public_profile_checked_at','')::timestamptz,
          sa.last_checked_at
        ) >= now() - interval '24 hours'
      )
  ) then
    raise exception 'Payout blocked: the tasker needs a verified % account with approved ownership proof and a recent account check before this social task can be approved.', v_platform;
  end if;

  return new;
end;
$function$;
