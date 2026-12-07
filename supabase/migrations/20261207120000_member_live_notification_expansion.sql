-- Member live notification expansion.
-- Adds Tasker availability/slot alerts, Poster submission/task-state alerts,
-- and account activation/VIP update alerts. Existing notification history is preserved.

create or replace function public.nt_notify_opted_in_available_task()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_was_available boolean := false;
  v_is_available boolean := false;
  v_new_slots boolean := false;
  v_event_title text := 'New task available';
  v_event_message text;
begin
  if tg_op = 'UPDATE' then
    v_was_available := public.nt_task_is_available_for_alert(old);
  end if;
  v_is_available := public.nt_task_is_available_for_alert(new);

  if tg_op = 'INSERT' and new.created_by is not null then
    perform public.nt_create_user_notification(new.created_by,'poster_task_created','Task received',
      'Your task "'||coalesce(new.title,'New task')||'" has been received. You can follow its review and payment status from your Poster dashboard.');
  elsif tg_op = 'UPDATE' and new.created_by is not null then
    if new.moderation_status is distinct from old.moderation_status then
      perform public.nt_create_user_notification(new.created_by,'poster_task_moderation','Task review updated',
        'The review status for "'||coalesce(new.title,'your task')||'" is now '||coalesce(new.moderation_status,'updated')||'. Open your Poster dashboard for details.');
    elsif new.payment_status is distinct from old.payment_status then
      perform public.nt_create_user_notification(new.created_by,'poster_task_payment','Task payment status updated',
        'The payment status for "'||coalesce(new.title,'your task')||'" is now '||coalesce(new.payment_status,'updated')||'. Open your Poster dashboard to review it.');
    elsif new.status is distinct from old.status or new.active is distinct from old.active then
      perform public.nt_create_user_notification(new.created_by,'poster_task_status','Task status updated',
        'The status of "'||coalesce(new.title,'your task')||'" has changed. Open your Poster dashboard for the latest details.');
    end if;
  end if;

  if tg_op = 'UPDATE' and v_is_available and v_was_available then
    v_new_slots :=
      coalesce(new.max_total_completions,0) > coalesce(old.max_total_completions,0)
      or coalesce(new.slots,0) > coalesce(old.slots,0);
  end if;

  if v_is_available and (tg_op = 'INSERT' or not v_was_available or v_new_slots) then
    if v_new_slots then
      v_event_title := 'More task slots available';
      v_event_message := left(coalesce(new.title,'A task') || ' has more available slots. Open Find Tasks to check the updated availability and reward.',500);
    else
      v_event_message := left(coalesce(new.title,'A new task') || ' is now available. Open Find Tasks to view the instructions and reward.',500);
    end if;
    insert into public.notifications (user_id,title,message,type,is_read)
    select p.id,v_event_title,v_event_message,
      case when v_new_slots then 'task_slots_added' else 'available_task' end,false
    from public.profiles p
    left join public.notification_settings s on s.user_id=p.id
    where coalesce(s.task_notifications,true) is true
      and p.id is distinct from new.created_by
      and lower(coalesce(p.role,'user')) in ('tasker','user')
      and p.is_activated is true
      and (
        lower(coalesce(new.task_audience,'normal'))='normal'
        or (lower(coalesce(new.task_audience,'normal'))='vip' and p.is_vip is true)
        or lower(coalesce(new.task_audience,'normal'))='activation'
      );
  end if;
  return new;
end;
$function$;

create or replace function public.nt_notify_task_submission_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_poster_id uuid;
  v_task_title text;
begin
  if tg_op='INSERT' then
    perform public.notify_active_admins('task_submission','New task proof submitted',
      'A tasker submitted proof for task #'||new.task_id::text||'. Review it in Task Submissions.');
    select t.created_by,t.title into v_poster_id,v_task_title from public.tasks t where t.id=new.task_id;
    if v_poster_id is not null and v_poster_id is distinct from new.user_id then
      perform public.nt_create_user_notification(v_poster_id,'poster_new_submission','New task submission',
        'A Tasker has submitted proof for "'||coalesce(v_task_title,'your task')||'". Open your Poster dashboard to review it.');
    end if;
  elsif new.status is distinct from old.status then
    perform public.nt_create_user_notification(new.user_id,'task_submission_status',
      case when upper(coalesce(new.status,'')) in ('APPROVED','COMPLETED','ACCEPTED') then 'Task proof approved'
           when upper(coalesce(new.status,'')) in ('REJECTED','DECLINED') then 'Task proof needs attention'
           else 'Task submission updated' end,
      'Your submission for task #'||new.task_id::text||' is now '||coalesce(new.status,'updated')||
      case when nullif(new.rejection_reason,'') is not null then '. Reason: '||left(new.rejection_reason,350) else '.' end);
  end if;
  return new;
end;
$function$;

create or replace function public.nt_notify_member_access_upgrade()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.is_activated is distinct from old.is_activated then
    perform public.nt_create_user_notification(new.id,'tasker_activation_status',
      case when new.is_activated is true then 'Tasker activation confirmed' else 'Tasker activation updated' end,
      case when new.is_activated is true
        then 'Your Tasker activation is now active. You can access eligible earning tasks while your activation remains valid.'
        else 'Your Tasker activation status has changed. Open your account profile to review the current status.' end);
  end if;
  if new.is_vip is distinct from old.is_vip then
    perform public.nt_create_user_notification(new.id,'vip_status',
      case when new.is_vip is true then 'VIP access activated' else 'VIP access updated' end,
      case when new.is_vip is true
        then 'Your VIP access is now active. Eligible VIP features and tasks are available in your account.'
        else 'Your VIP access status has changed. Open your account profile to review the current status.' end);
  end if;
  return new;
end;
$function$;

drop trigger if exists nt_member_access_upgrade_notification on public.profiles;
create trigger nt_member_access_upgrade_notification
after update of is_activated, is_vip on public.profiles
for each row
when (old.is_activated is distinct from new.is_activated or old.is_vip is distinct from new.is_vip)
execute function public.nt_notify_member_access_upgrade();

revoke all on function public.nt_notify_member_access_upgrade() from public, anon, authenticated;
