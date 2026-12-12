-- Notify active Admins when each stage of a WhatsApp Status submission arrives.
-- The initial insert may contain both initial proofs; the final proof is proof3_path.
create or replace function public.nt_notify_whatsapp_status_admin_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_task_label text;
  v_tasker_label text := 'Tasker ' || left(coalesce(new.user_id::text,''),8);
begin
  select coalesce(title,'WhatsApp Status campaign')
    into v_task_label
    from public.whatsapp_status_tasks
   where id = new.task_id;

  if tg_op = 'INSERT' then
    if new.proof2_path is not null then
      perform public.notify_active_admins(
        'whatsapp_status_initial_proofs',
        'WhatsApp Status initial proofs received',
        v_tasker_label || ' submitted the initial banner and link Status proofs for "' ||
        coalesce(v_task_label,'WhatsApp Status campaign') ||
        '". Review the evidence in WhatsApp Status proofs.'
      );
    else
      perform public.notify_active_admins(
        'whatsapp_status_submission',
        'New WhatsApp Status submission',
        v_tasker_label || ' submitted initial Status proof for "' ||
        coalesce(v_task_label,'WhatsApp Status campaign') ||
        '". Review the evidence in WhatsApp Status proofs.'
      );
    end if;
    return new;
  end if;

  if new.proof2_path is not null and old.proof2_path is null then
    perform public.notify_active_admins(
      'whatsapp_status_second_proof',
      'Second WhatsApp Status proof received',
      v_tasker_label || ' submitted the second initial Status proof. Review both initial proofs.'
    );
  end if;

  if new.proof3_path is not null and old.proof3_path is null then
    perform public.notify_active_admins(
      'whatsapp_status_final_proof',
      'Final 24-hour WhatsApp Status proof received',
      v_tasker_label || ' submitted the final 24-hour screenshot. Review the time, views and visible engagement before approval.'
    );
  end if;

  if new.afternoon_submitted_at is not null and old.afternoon_submitted_at is null then
    perform public.notify_active_admins(
      'whatsapp_status_afternoon','WhatsApp Status afternoon evidence received',
      v_tasker_label || ' submitted afternoon evidence. Review the submission.'
    );
  end if;
  if new.night_submitted_at is not null and old.night_submitted_at is null then
    perform public.notify_active_admins(
      'whatsapp_status_night','WhatsApp Status night evidence received',
      v_tasker_label || ' submitted night evidence. Review the submission.'
    );
  end if;
  if new.status is distinct from old.status then
    if new.status='approved_pending_payout' then
      perform public.notify_active_admins(
        'whatsapp_status_verified','WhatsApp Status evidence verified',
        v_tasker_label || ' was verified by an Admin. Wallet reward is scheduled for 24 hours after verification.'
      );
    elsif new.status='rejected' then
      perform public.notify_active_admins(
        'whatsapp_status_rejected','WhatsApp Status submission rejected',
        v_tasker_label || ' submission was rejected. Open WhatsApp Status proofs to review the decision and reason.'
      );
    elsif new.status='approved' and old.status='approved_pending_payout' then
      perform public.notify_active_admins(
        'whatsapp_status_paid','WhatsApp Status reward credited',
        v_tasker_label || ' received the scheduled WhatsApp Status reward in their NAIJA TASK wallet.'
      );
    end if;
  end if;
  return new;
end;
$function$;
