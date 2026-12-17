-- Confirm verified Flutterwave poster payments immediately while keeping the task
-- inactive and in the existing administrator moderation queue.
create or replace function public.finalize_verified_poster_payment(
  p_payment_id bigint,
  p_tx_ref text,
  p_transaction_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_payment public.poster_payments%rowtype;
  v_task public.tasks%rowtype;
  v_event_key text;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'This payment finalization endpoint is restricted to the verified payment server.';
  end if;

  if p_payment_id is null or p_payment_id < 1
     or nullif(trim(coalesce(p_tx_ref, '')), '') is null
     or nullif(trim(coalesce(p_transaction_id, '')), '') is null then
    raise exception 'A valid payment ID, Flutterwave reference and transaction ID are required.';
  end if;

  select * into v_payment
  from public.poster_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Poster payment record was not found.';
  end if;

  if lower(coalesce(v_payment.payment_method, '')) <> 'flutterwave'
     or v_payment.tx_ref is distinct from p_tx_ref then
    raise exception 'The payment method or Flutterwave reference does not match this payment record.';
  end if;

  if v_payment.flw_transaction_id is not null
     and v_payment.flw_transaction_id <> p_transaction_id then
    raise exception 'This payment is already linked to a different Flutterwave transaction.';
  end if;

  if not exists (
    select 1
    from public.flutterwave_transaction_ledger l
    where l.transaction_id = p_transaction_id
      and l.payment_table = 'poster_payments'
      and l.payment_record_id = v_payment.id::text
      and l.tx_ref = p_tx_ref
      and l.user_id = v_payment.poster_id
      and round(l.amount, 2) = round(v_payment.amount, 2)
      and l.currency = 'NGN'
  ) then
    raise exception 'The verified Flutterwave transaction ledger record is missing or does not match this payment.';
  end if;

  select * into v_task
  from public.tasks
  where id = v_payment.task_id
  for update;

  if not found or v_task.created_by is distinct from v_payment.poster_id then
    raise exception 'The task does not belong to the Poster who made this payment.';
  end if;

  if coalesce(v_task.total_funding_required, 0) <= 0
     or round(v_payment.amount, 2) <> round(v_task.total_funding_required, 2) then
    raise exception 'The verified payment does not match the task funding requirement.';
  end if;

  perform set_config('naija.system_write', 'yes', true);

  update public.poster_payments
  set status = 'APPROVED',
      payment_status = 'paid',
      flw_transaction_id = p_transaction_id,
      verified_at = coalesce(verified_at, now()),
      confirmed_at = coalesce(confirmed_at, now()),
      rejection_reason = null
  where id = v_payment.id;

  update public.tasks
  set payment_status = 'PAID',
      funded_amount = total_funding_required,
      active = case
        when upper(coalesce(moderation_status, '')) = 'APPROVED'
         and upper(coalesce(status, '')) = 'LIVE'
        then active
        else false
      end,
      status = case
        when upper(coalesce(status, '')) in ('PAYMENT_REQUIRED', 'UNDER_REVIEW')
        then 'UNDER_REVIEW'
        else status
      end,
      moderation_status = case
        when upper(coalesce(moderation_status, '')) in ('APPROVED', 'REJECTED', 'DELETED')
        then moderation_status
        else 'PENDING_REVIEW'
      end
  where id = v_task.id
  returning * into v_task;

  if upper(coalesce(v_task.moderation_status, '')) = 'PENDING_REVIEW'
     and upper(coalesce(v_task.status, '')) = 'UNDER_REVIEW'
     and v_task.active is false then
    v_event_key := 'poster-task-review:' || v_task.id::text;

    insert into public.admin_notifications
      (user_id, type, title, message, severity, action_url, event_key)
    select a.user_id,
      'poster_task_review',
      'Paid Poster task awaiting review',
      left('Task "' || coalesce(v_task.title, 'Untitled task') ||
        '" (Task #' || v_task.id::text || ') has a verified Flutterwave payment of ₦' ||
        to_char(v_payment.amount, 'FM999,999,999,990.00') ||
        '. Payment is approved; inspect the full task in Admin > Task Manager before publishing.', 1000),
      'important',
      '/admin.html#tasks',
      v_event_key
    from public.admin_users a
    where a.active is true
      and not exists (
        select 1 from public.admin_notifications n
        where n.user_id = a.user_id and n.event_key = v_event_key
      );
  end if;

  return jsonb_build_object(
    'success', true,
    'payment_id', v_payment.id,
    'task_id', v_task.id,
    'payment_status', 'paid',
    'payment_approval_status', 'APPROVED',
    'task_status', v_task.status,
    'task_moderation_status', v_task.moderation_status,
    'task_published', v_task.active
  );
end;
$function$;

revoke all on function public.finalize_verified_poster_payment(bigint, text, text) from public, anon, authenticated;
grant execute on function public.finalize_verified_poster_payment(bigint, text, text) to service_role;
