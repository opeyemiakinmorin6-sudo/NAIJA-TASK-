-- Enforce the saved verified social username at the final task-approval boundary.
-- This keeps admin approval and wallet payout aligned with the existing username gate.
create or replace function public.nt_validate_verified_username_before_task_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_task record;
  v_platform text;
  v_proof jsonb := '{}'::jsonb;
  v_username text;
  v_match boolean := false;
begin
  if upper(coalesce(new.status,'')) not in ('APPROVED','COMPLETED','SUCCESS')
     or upper(coalesce(old.status,'')) in ('APPROVED','COMPLETED','SUCCESS') then
    return new;
  end if;

  select t.id,t.service_key,t.task_type,t.title,t.description,t.task_kind,t.task_link,t.post_link
    into v_task
  from public.tasks t
  where t.id = new.task_id;

  if not found then
    raise exception 'The task for this submission could not be found.';
  end if;

  v_platform := public.nt_required_account_platform(
    v_task.service_key,v_task.task_type,
    concat_ws(' ',v_task.title,v_task.description,v_task.task_link,v_task.post_link),
    v_task.task_kind
  );

  if v_platform is null
     or v_platform in ('website','trustpilot','google_business','blog','online_store','forum') then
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

  v_username := lower(regexp_replace(btrim(coalesce(v_proof->>'text','')),'^@+',''));
  if v_username = '' then
    raise exception 'Cannot approve payout: the submitted social username is missing.';
  end if;

  select exists (
    select 1
    from public.social_accounts sa
    where sa.user_id = new.user_id
      and lower(regexp_replace(coalesce(sa.platform,''),'[^a-z0-9]+','','g')) =
          lower(regexp_replace(v_platform,'[^a-z0-9]+','','g'))
      and sa.verification_status = 'verified'
      and coalesce(sa.reverify_required,false) = false
      and v_username in (
        lower(regexp_replace(btrim(coalesce(sa.normalized_identifier,'')),'^@+','')),
        lower(regexp_replace(btrim(coalesce(sa.username,'')),'^@+',''))
      )
      and not exists (
        select 1 from public.social_account_claim_requests cr
        where cr.account_id=sa.id and cr.status='pending'
      )
  ) into v_match;

  if not v_match then
    raise exception 'Cannot approve payout: the submitted username does not match a currently verified social account saved to this Tasker profile.';
  end if;

  return new;
end
$function$;

drop trigger if exists nt_validate_verified_username_before_task_approval
  on public.task_submissions;

create trigger nt_validate_verified_username_before_task_approval
before update of status on public.task_submissions
for each row
execute function public.nt_validate_verified_username_before_task_approval();
