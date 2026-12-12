-- New WhatsApp Status submissions use one original proof.
-- Existing legacy, nine-photo and three-photo submissions retain their old review paths.

alter table public.whatsapp_status_submissions
  drop constraint if exists whatsapp_status_evidence_format_check;
alter table public.whatsapp_status_submissions
  add constraint whatsapp_status_evidence_format_check
  check (evidence_format in ('legacy','nine_photo','three_photo','single_proof')) not valid;
alter table public.whatsapp_status_submissions
  validate constraint whatsapp_status_evidence_format_check;

create or replace function public.guard_whatsapp_status_submission_insert()
returns trigger language plpgsql set search_path=public,storage as $$
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid()
     or not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='tasker')
     or not exists(select 1 from public.whatsapp_status_tasks t where t.id=new.task_id and t.status='active') then
    raise exception 'Only a signed-in Tasker can start an active WhatsApp Status task';
  end if;
  if new.proof1_path is null or new.proof1_path not like auth.uid()::text||'/%'
     or not exists(select 1 from storage.objects o where o.bucket_id='whatsapp-status-proofs' and o.name=new.proof1_path) then
    raise exception 'Upload your WhatsApp Status proof first';
  end if;
  if nullif(btrim(new.whatsapp_display_name),'') is null then
    raise exception 'Enter the WhatsApp display name shown on your Status';
  end if;
  if nullif(btrim(new.posted_link),'') is null or new.posted_link !~* '^https?://' then
    raise exception 'Enter the link included in your Status';
  end if;
  new.evidence_format:='single_proof';
  new.proof1_submitted_at:=now();
  new.morning_views_path:=null; new.morning_engagement_path:=null; new.morning_views_count:=null;
  new.afternoon_status_path:=null; new.afternoon_views_path:=null; new.afternoon_engagement_path:=null;
  new.afternoon_views_count:=null; new.afternoon_submitted_at:=null;
  new.night_status_path:=null; new.night_views_path:=null; new.night_engagement_path:=null;
  new.night_views_count:=null; new.night_submitted_at:=null;
  new.proof2_path:=null; new.proof2_submitted_at:=null;
  new.proof3_path:=null; new.proof3_submitted_at:=null;
  new.status:='pending'; new.rejection_reason:=null; new.reviewed_by:=null; new.reviewed_at:=null;
  new.reward_paid_at:=null; new.payout_due_at:=null; new.approved_reward:=null; new.views_count:=null;
  return new;
end;
$$;

create or replace function public.guard_whatsapp_status_evidence_approval()
returns trigger language plpgsql security definer set search_path=public,storage as $$
declare v_paths text[]; v_distinct_count integer;
begin
  if new.status='approved_pending_payout' and old.status='pending' then
    if new.evidence_format='single_proof' then
      if new.proof1_path is null then raise exception 'The single WhatsApp Status proof is required before approval'; end if;
      if now()<new.proof1_submitted_at+interval '24 hours' then raise exception 'The full 24-hour Status period has not elapsed yet'; end if;
      v_paths:=array[new.proof1_path];
    elsif new.evidence_format='three_photo' then
      if new.proof1_path is null or new.afternoon_status_path is null or new.night_status_path is null
         or new.afternoon_submitted_at is null or new.night_submitted_at is null
         or new.afternoon_submitted_at < new.proof1_submitted_at+interval '7 hours'
         or new.afternoon_submitted_at > new.proof1_submitted_at+interval '10 hours'
         or new.night_submitted_at < new.proof1_submitted_at+interval '15 hours'
         or new.night_submitted_at > new.proof1_submitted_at+interval '18 hours' then
        raise exception 'Submit one morning, one afternoon and one night photo in their scheduled windows before approval';
      end if;
      v_paths:=array[new.proof1_path,new.afternoon_status_path,new.night_status_path];
    elsif new.morning_views_path is not null then
      v_paths:=array[new.proof1_path,new.morning_views_path,new.morning_engagement_path,new.afternoon_status_path,new.afternoon_views_path,new.afternoon_engagement_path,new.night_status_path,new.night_views_path,new.night_engagement_path];
      if array_position(v_paths,null) is not null then raise exception 'All nine WhatsApp Status evidence photos are required before approval'; end if;
    else
      v_paths:=array[new.proof1_path,new.proof2_path,new.proof3_path];
      if array_position(v_paths,null) is not null then raise exception 'All three legacy WhatsApp proof files are required before approval'; end if;
    end if;
    select count(distinct p) into v_distinct_count from unnest(v_paths) as p;
    if cardinality(v_paths)<>v_distinct_count then raise exception 'The same uploaded image cannot be reused for multiple evidence slots'; end if;
    if exists(select 1 from unnest(v_paths) u(path) left join storage.objects o
      on o.bucket_id='whatsapp-status-proofs' and o.name=u.path
      where o.name is null or u.path not like new.user_id::text||'/%') then
      raise exception 'Every evidence file must exist in the Tasker private proof folder';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_whatsapp_status_evidence_approval() from public,anon,authenticated;

create or replace function public.review_whatsapp_status_submission(
  p_submission_id uuid,p_decision text,p_rejection_reason text default null
)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_admin boolean; v_sub public.whatsapp_status_submissions%rowtype; v_reward numeric(12,2); v_due timestamptz;
begin
  select (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
    or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)) into v_admin;
  if auth.uid() is null or not coalesce(v_admin,false) then raise exception 'Administrator access required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
  select * into v_sub from public.whatsapp_status_submissions where id=p_submission_id for update;
  if not found then raise exception 'Submission not found'; end if;
  if v_sub.status<>'pending' then raise exception 'Submission has already been reviewed'; end if;
  if p_decision='approved' then
    if v_sub.evidence_format='single_proof' then
      if v_sub.proof1_path is null then raise exception 'The single Status proof is missing'; end if;
    elsif v_sub.evidence_format='three_photo' then
      if v_sub.proof1_path is null or v_sub.afternoon_status_path is null or v_sub.night_status_path is null
         or v_sub.afternoon_submitted_at is null or v_sub.night_submitted_at is null
         or v_sub.afternoon_submitted_at < v_sub.proof1_submitted_at+interval '7 hours'
         or v_sub.afternoon_submitted_at > v_sub.proof1_submitted_at+interval '10 hours'
         or v_sub.night_submitted_at < v_sub.proof1_submitted_at+interval '15 hours'
         or v_sub.night_submitted_at > v_sub.proof1_submitted_at+interval '18 hours' then
        raise exception 'All three checkpoint photos must be submitted in their allowed time windows';
      end if;
    elsif v_sub.morning_views_path is not null then
      if v_sub.proof1_path is null or v_sub.morning_engagement_path is null or v_sub.afternoon_status_path is null
         or v_sub.afternoon_views_path is null or v_sub.afternoon_engagement_path is null
         or v_sub.night_status_path is null or v_sub.night_views_path is null or v_sub.night_engagement_path is null
         or v_sub.morning_views_count is null or v_sub.afternoon_views_count is null or v_sub.night_views_count is null
         or v_sub.afternoon_submitted_at is null or v_sub.night_submitted_at is null
         or v_sub.afternoon_submitted_at < v_sub.proof1_submitted_at+interval '7 hours'
         or v_sub.afternoon_submitted_at > v_sub.proof1_submitted_at+interval '10 hours'
         or v_sub.night_submitted_at < v_sub.proof1_submitted_at+interval '15 hours'
         or v_sub.night_submitted_at > v_sub.proof1_submitted_at+interval '18 hours' then
        raise exception 'All nine morning, afternoon and night evidence photos are required within their checkpoint windows';
      end if;
    else
      if v_sub.proof1_path is null or v_sub.proof2_path is null or v_sub.proof3_path is null
         or v_sub.proof1_submitted_at is null or v_sub.proof2_submitted_at is null or v_sub.proof3_submitted_at is null
         or v_sub.proof2_submitted_at < v_sub.proof1_submitted_at+interval '23 hours'
         or v_sub.proof2_submitted_at > v_sub.proof1_submitted_at+interval '24 hours 15 minutes'
         or v_sub.proof3_submitted_at < v_sub.proof2_submitted_at
         or v_sub.proof3_submitted_at > v_sub.proof1_submitted_at+interval '24 hours 15 minutes' then
        raise exception 'All legacy proof stages must be submitted in their allowed time window';
      end if;
    end if;
    if now()<v_sub.proof1_submitted_at+interval '24 hours' then raise exception 'The full 24-hour Status period has not elapsed yet'; end if;
    select reward into v_reward from public.whatsapp_status_tasks where id=v_sub.task_id;
    if v_reward is null or v_reward<=0 then raise exception 'Task reward is unavailable'; end if;
    v_due:=now()+interval '24 hours';
    update public.whatsapp_status_submissions set status='approved_pending_payout',reviewed_by=auth.uid(),
      reviewed_at=now(),payout_due_at=v_due,approved_reward=v_reward,reward_paid_at=null,rejection_reason=null
      where id=p_submission_id;
    return jsonb_build_object('success',true,'status','approved_pending_payout','reward',v_reward,'payout_due_at',v_due,
      'message','Evidence verified. The approved reward is scheduled for automatic credit 24 hours after verification.');
  else
    if nullif(btrim(p_rejection_reason),'') is null then raise exception 'A rejection reason is required'; end if;
    update public.whatsapp_status_submissions set status='rejected',rejection_reason=left(btrim(p_rejection_reason),500),
      reviewed_by=auth.uid(),reviewed_at=now(),payout_due_at=null,approved_reward=null where id=p_submission_id;
    return jsonb_build_object('success',true,'status','rejected','reward',0);
  end if;
end;
$$;
revoke all on function public.review_whatsapp_status_submission(uuid,text,text) from public,anon;
grant execute on function public.review_whatsapp_status_submission(uuid,text,text) to authenticated;

create or replace function public.guard_whatsapp_status_single_proof_lock()
returns trigger language plpgsql set search_path=public as $$
declare v_admin boolean;
begin
  select (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
    or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)) into v_admin;
  if coalesce(v_admin,false) or old.evidence_format<>'single_proof' then return new; end if;
  if new.proof2_path is distinct from old.proof2_path or new.proof2_submitted_at is distinct from old.proof2_submitted_at
     or new.proof3_path is distinct from old.proof3_path or new.proof3_submitted_at is distinct from old.proof3_submitted_at
     or new.morning_views_path is distinct from old.morning_views_path or new.morning_engagement_path is distinct from old.morning_engagement_path
     or new.morning_views_count is distinct from old.morning_views_count
     or new.afternoon_status_path is distinct from old.afternoon_status_path or new.afternoon_views_path is distinct from old.afternoon_views_path
     or new.afternoon_engagement_path is distinct from old.afternoon_engagement_path or new.afternoon_views_count is distinct from old.afternoon_views_count
     or new.afternoon_submitted_at is distinct from old.afternoon_submitted_at
     or new.night_status_path is distinct from old.night_status_path or new.night_views_path is distinct from old.night_views_path
     or new.night_engagement_path is distinct from old.night_engagement_path or new.night_views_count is distinct from old.night_views_count
     or new.night_submitted_at is distinct from old.night_submitted_at or new.views_count is distinct from old.views_count then
    raise exception 'This WhatsApp Status task accepts one proof only';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_whatsapp_status_single_proof_lock() from public,anon,authenticated;
drop trigger if exists zzz_guard_whatsapp_status_single_proof_lock on public.whatsapp_status_submissions;
create trigger zzz_guard_whatsapp_status_single_proof_lock before update on public.whatsapp_status_submissions
for each row execute function public.guard_whatsapp_status_single_proof_lock();

do $$
declare v_def text;
begin
  select pg_get_functiondef('public.nt_whatsapp_status_checkpoint_reminders()'::regprocedure) into v_def;
  if position('evidence_format <> ''single_proof''' in v_def)=0 then
    v_def:=replace(v_def,
      'where status=''pending'' and proof1_submitted_at<=now()-interval ''7 hours''',
      'where status=''pending'' and evidence_format <> ''single_proof'' and proof1_submitted_at<=now()-interval ''7 hours''');
    execute v_def;
  end if;
end $$;

create or replace function public.nt_notify_whatsapp_status_admin_activity()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_task_label text; v_tasker_label text := 'Tasker ' || left(coalesce(new.user_id::text,''),8);
begin
  select coalesce(title,'WhatsApp Status campaign') into v_task_label
    from public.whatsapp_status_tasks where id=new.task_id;
  if tg_op='INSERT' then
    perform public.notify_active_admins('whatsapp_status_submission','New WhatsApp Status submission',
      v_tasker_label || ' submitted one Status proof for "' || coalesce(v_task_label,'WhatsApp Status campaign') ||
      '". Review the original proof in WhatsApp Status proofs.');
    return new;
  end if;
  if new.afternoon_submitted_at is not null and old.afternoon_submitted_at is null then
    perform public.notify_active_admins('whatsapp_status_afternoon','WhatsApp Status afternoon evidence received',
      v_tasker_label || ' submitted afternoon evidence. Review the submission.');
  end if;
  if new.night_submitted_at is not null and old.night_submitted_at is null then
    perform public.notify_active_admins('whatsapp_status_night','WhatsApp Status night evidence received',
      v_tasker_label || ' submitted night evidence. Review the submission.');
  end if;
  if new.status is distinct from old.status then
    if new.status='approved_pending_payout' then
      perform public.notify_active_admins('whatsapp_status_verified','WhatsApp Status evidence verified',
        v_tasker_label || ' was verified by an Admin. Wallet reward is scheduled for 24 hours after verification.');
    elsif new.status='rejected' then
      perform public.notify_active_admins('whatsapp_status_rejected','WhatsApp Status submission rejected',
        v_tasker_label || ' submission was rejected. Open WhatsApp Status proofs to review the decision and reason.');
    elsif new.status='approved' and old.status='approved_pending_payout' then
      perform public.notify_active_admins('whatsapp_status_paid','WhatsApp Status reward credited',
        v_tasker_label || ' received the scheduled WhatsApp Status reward in their NAIJA TASK wallet.');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.nt_notify_whatsapp_status_admin_activity() from public,anon,authenticated;
