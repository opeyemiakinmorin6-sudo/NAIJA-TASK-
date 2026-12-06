-- NAIJA TASK Marketplace checkout, stock protection, seller payout and refund support.
-- Applied to the live Supabase project on 2026-12-06.
-- Checkout collects through the NAIJA TASK Flutterwave merchant account.
-- Seller payouts are not split automatically: they remain blocked until delivery/dispute checks,
-- then an administrator makes the bank transfer and records its real reference.

begin;

alter table public.marketplace_orders
  add column if not exists stock_reservation_status text not null default 'not_reserved',
  add column if not exists payment_started_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.marketplace_orders'::regclass
      and conname='marketplace_orders_stock_reservation_status_check'
  ) then
    alter table public.marketplace_orders
      add constraint marketplace_orders_stock_reservation_status_check
      check (stock_reservation_status in ('not_reserved','reserved','committed','released'));
  end if;
end $$;

create or replace function public.marketplace_start_checkout(p_order_id uuid,p_buyer_id uuid,p_tx_ref text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_order public.marketplace_orders%rowtype; v_stock integer;
begin
  if p_order_id is null or p_buyer_id is null or nullif(btrim(p_tx_ref),'') is null then
    raise exception 'Invalid marketplace checkout request.';
  end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found or v_order.buyer_id is distinct from p_buyer_id then
    raise exception 'Marketplace order not found for this buyer.';
  end if;
  if v_order.payment_status='paid' then
    return jsonb_build_object('success',true,'already_paid',true,'order_id',v_order.id);
  end if;
  if v_order.status not in ('seller_approved_pending_payment','awaiting_payment')
     or v_order.payment_status <> 'pending' then
    raise exception 'The seller must approve this order before checkout.';
  end if;
  if v_order.stock_reservation_status='reserved' then
    if v_order.tx_ref=p_tx_ref then
      return jsonb_build_object('success',true,'already_reserved',true,'order_id',v_order.id,'tx_ref',v_order.tx_ref,'amount',v_order.total_amount);
    end if;
    raise exception 'This order already has a pending payment reference. Check it before starting another payment.';
  end if;
  if v_order.stock_reservation_status='committed' then raise exception 'The stock for this order has already been committed.'; end if;
  select stock into v_stock from public.marketplace where id=v_order.product_id and status='active' for update;
  if not found or v_stock is null or v_stock < v_order.quantity then
    raise exception 'The seller no longer has enough active stock for this order.';
  end if;
  update public.marketplace set stock=stock-v_order.quantity,updated_at=now() where id=v_order.product_id;
  update public.marketplace_orders
  set tx_ref=p_tx_ref,status='awaiting_payment',protection_status='provider_pending',
      stock_reservation_status='reserved',payment_started_at=now(),payout_status='blocked',updated_at=now()
  where id=p_order_id;
  return jsonb_build_object('success',true,'order_id',p_order_id,'tx_ref',p_tx_ref,'amount',v_order.total_amount);
end;
$$;

create or replace function public.marketplace_release_checkout_reservation(p_order_id uuid,p_tx_ref text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_order public.marketplace_orders%rowtype;
begin
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found then raise exception 'Marketplace order not found.'; end if;
  if v_order.payment_status='paid' or v_order.stock_reservation_status='committed' then
    raise exception 'A paid order cannot have its stock reservation released.';
  end if;
  if v_order.tx_ref is distinct from p_tx_ref then raise exception 'The payment reference does not match this order.'; end if;
  if v_order.stock_reservation_status='reserved' then
    update public.marketplace set stock=stock+v_order.quantity,updated_at=now() where id=v_order.product_id;
    if not found then raise exception 'Could not restore the reserved product stock. Administrator review is required.'; end if;
  end if;
  update public.marketplace_orders
  set tx_ref=null,flw_transaction_id=null,paid_at=null,payment_started_at=null,
      payment_status='pending',protection_status='not_configured',payout_status='not_ready',
      stock_reservation_status='released',status='seller_approved_pending_payment',updated_at=now()
  where id=p_order_id;
  return jsonb_build_object('success',true,'released',true);
end;
$$;

create or replace function public.marketplace_mark_checkout_paid(p_order_id uuid,p_buyer_id uuid,p_tx_ref text,p_flw_transaction_id text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_order public.marketplace_orders%rowtype;
begin
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found or v_order.buyer_id is distinct from p_buyer_id then raise exception 'Marketplace order not found for this buyer.'; end if;
  if v_order.payment_status='paid' then
    if v_order.tx_ref=p_tx_ref and v_order.flw_transaction_id=p_flw_transaction_id then
      return jsonb_build_object('success',true,'already_paid',true,'order_id',v_order.id);
    end if;
    raise exception 'This order was already paid using a different transaction.';
  end if;
  if v_order.tx_ref is distinct from p_tx_ref or v_order.stock_reservation_status <> 'reserved'
     or v_order.payment_status <> 'pending' or v_order.protection_status <> 'provider_pending' then
    raise exception 'The order is not in a valid state for payment confirmation.';
  end if;
  update public.marketplace_orders
  set payment_status='paid',flw_transaction_id=p_flw_transaction_id,paid_at=now(),
      protection_status='held',payout_status='blocked',status='paid_awaiting_dispatch',
      stock_reservation_status='committed',updated_at=now()
  where id=p_order_id;
  return jsonb_build_object('success',true,'already_paid',false,'order_id',p_order_id,'protection_status','held');
end;
$$;

revoke all on function public.marketplace_start_checkout(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.marketplace_release_checkout_reservation(uuid,text) from public,anon,authenticated;
revoke all on function public.marketplace_mark_checkout_paid(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.marketplace_start_checkout(uuid,uuid,text) to service_role;
grant execute on function public.marketplace_release_checkout_reservation(uuid,text) to service_role;
grant execute on function public.marketplace_mark_checkout_paid(uuid,uuid,text,text) to service_role;

create or replace function public.marketplace_seller_decide_order(p_order_id uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_order public.marketplace_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in before responding to an order request.'; end if;
  if p_decision is null or p_decision not in ('approve','decline') then raise exception 'Choose approve or decline.'; end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found then raise exception 'Order request not found.'; end if;
  if v_order.seller_id is distinct from auth.uid() then raise exception 'Only the product seller can respond to this request.'; end if;
  if v_order.status <> 'order_request_pending' or v_order.payment_status <> 'pending'
     or v_order.protection_status <> 'not_configured' then raise exception 'This order request can no longer be changed.'; end if;
  if p_decision='approve' then
    update public.marketplace_orders set status='seller_approved_pending_payment',updated_at=now() where id=p_order_id;
    return jsonb_build_object('success',true,'status','seller_approved_pending_payment',
      'message','You approved the order request. The buyer can now pay securely through Flutterwave. Do not dispatch until payment is verified.');
  end if;
  update public.marketplace_orders set status='seller_declined',updated_at=now() where id=p_order_id;
  return jsonb_build_object('success',true,'status','seller_declined','message','You declined this order request.');
end;
$$;

alter table public.bank_accounts
  add column if not exists bank_code text,
  add column if not exists is_verified boolean not null default false,
  add column if not exists verified_at timestamptz;

create unique index if not exists bank_accounts_user_bank_account_unique
  on public.bank_accounts(user_id,bank_code,account_number);
create unique index if not exists bank_accounts_one_default_per_user
  on public.bank_accounts(user_id)
  where is_default=true and user_id is not null;

drop policy if exists bank_accounts_insert_own on public.bank_accounts;
drop policy if exists bank_accounts_update_own on public.bank_accounts;
drop policy if exists bank_accounts_delete_own on public.bank_accounts;
revoke insert,update,delete on public.bank_accounts from anon,authenticated;
grant select on public.bank_accounts to authenticated;


drop policy if exists bank_accounts_insert_own on public.bank_accounts;
drop policy if exists bank_accounts_update_own on public.bank_accounts;
drop policy if exists bank_accounts_delete_own on public.bank_accounts;
revoke insert,update,delete on public.bank_accounts from anon,authenticated;
grant select on public.bank_accounts to authenticated;

drop policy if exists marketplace_payouts_admin_read on public.marketplace_payouts;
drop policy if exists marketplace_payouts_admin_manage on public.marketplace_payouts;
create policy marketplace_payouts_admin_manage on public.marketplace_payouts
  for all to authenticated
  using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.active is true))
  with check (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.active is true));

drop policy if exists marketplace_refunds_admin_read on public.marketplace_refunds;
drop policy if exists marketplace_refunds_admin_manage on public.marketplace_refunds;
create policy marketplace_refunds_admin_manage on public.marketplace_refunds
  for all to authenticated
  using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.active is true))
  with check (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.active is true));

create or replace function public.admin_mark_marketplace_payout_paid(p_payout_id uuid,p_provider_reference text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,auth as $$
declare v_admin uuid:=auth.uid(); v_payout public.marketplace_payouts%rowtype; v_order public.marketplace_orders%rowtype;
begin
  if v_admin is null or not exists(select 1 from public.admin_users a where a.user_id=v_admin and a.active is true) then
    raise exception 'Administrator access is required.';
  end if;
  if p_payout_id is null or nullif(btrim(p_provider_reference),'') is null or length(btrim(p_provider_reference))>160 then
    raise exception 'Enter the real bank transfer reference before recording a payout.';
  end if;
  select * into v_payout from public.marketplace_payouts where id=p_payout_id for update;
  if not found then raise exception 'Marketplace payout record not found.'; end if;
  if v_payout.status='paid' then
    if v_payout.provider_reference=btrim(p_provider_reference) then return jsonb_build_object('success',true,'already_paid',true); end if;
    raise exception 'This payout is already marked paid with a different reference.';
  end if;
  if v_payout.status not in ('eligible','processing') then raise exception 'This marketplace payout is not eligible for payment.'; end if;
  select * into v_order from public.marketplace_orders where id=v_payout.order_id for update;
  if not found or v_order.seller_id is distinct from v_payout.seller_id then raise exception 'The seller and order do not match this payout.'; end if;
  if v_order.payment_status <> 'paid' or v_order.protection_status <> 'held' or v_order.payout_status <> 'eligible'
     or v_order.dispute_status not in ('none','resolved_seller')
     or not (v_order.buyer_confirmed_at is not null or v_order.payout_release_after <= now())
     or exists(select 1 from public.marketplace_disputes d where d.order_id=v_order.id and d.status in ('open','under_review','awaiting_evidence'))
     or exists(select 1 from public.marketplace_reports r where (r.order_id=v_order.id or r.product_id=v_order.product_id) and r.status in ('open','triaged','under_review','upheld')) then
    raise exception 'Buyer protection or dispute checks are not complete. This payout must remain on hold.';
  end if;
  if not exists(select 1 from public.bank_accounts b where b.user_id=v_payout.seller_id and b.is_verified=true
      and nullif(btrim(b.account_number),'') is not null and nullif(btrim(b.account_name),'') is not null
      and nullif(btrim(b.bank_name),'') is not null and nullif(btrim(b.bank_code),'') is not null) then
    raise exception 'The seller must save and verify a bank account before payout.';
  end if;
  update public.marketplace_payouts set status='paid',provider='manual_bank_transfer',provider_reference=btrim(p_provider_reference),processed_at=now(),failure_reason=null where id=p_payout_id;
  update public.marketplace_orders set payout_status='paid',protection_status='released',updated_at=now() where id=v_order.id;
  return jsonb_build_object('success',true,'already_paid',false,'order_id',v_order.id,'seller_id',v_payout.seller_id,'amount',v_payout.amount);
end;
$$;

revoke all on function public.admin_mark_marketplace_payout_paid(uuid,text) from public,anon;
grant execute on function public.admin_mark_marketplace_payout_paid(uuid,text) to authenticated;

create or replace function public.admin_create_marketplace_refund_request(p_dispute_id uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,auth as $$
declare v_admin uuid:=auth.uid(); v_dispute public.marketplace_disputes%rowtype; v_order public.marketplace_orders%rowtype; v_refund public.marketplace_refunds%rowtype;
begin
  if v_admin is null or not exists(select 1 from public.admin_users a where a.user_id=v_admin and a.active is true) then
    raise exception 'Administrator access is required.';
  end if;
  select * into v_dispute from public.marketplace_disputes where id=p_dispute_id for update;
  if not found then raise exception 'Marketplace dispute not found.'; end if;
  if v_dispute.status <> 'resolved_buyer' then raise exception 'Resolve the dispute in the buyer''s favour before creating a refund.'; end if;
  select * into v_order from public.marketplace_orders where id=v_dispute.order_id for update;
  if not found or v_order.payment_status <> 'paid' or nullif(v_order.flw_transaction_id,'') is null then
    raise exception 'This order has no verified Flutterwave payment to refund.';
  end if;
  if v_order.payout_status='paid' or v_order.protection_status='released' then
    raise exception 'The seller has already been paid. Handle this case manually; an automatic refund is blocked.';
  end if;
  select * into v_refund from public.marketplace_refunds where dispute_id=p_dispute_id for update;
  if found then return jsonb_build_object('success',true,'refund_id',v_refund.id,'status',v_refund.status,'already_exists',true); end if;
  if v_order.total_amount < 100 then
    raise exception 'This order is below Flutterwave''s NGN 100 refund minimum. Use a verified manual refund and record it through support.';
  end if;
  insert into public.marketplace_refunds(dispute_id,order_id,buyer_id,amount,currency,status,provider,idempotency_key,created_by)
  values(p_dispute_id,v_order.id,v_order.buyer_id,v_order.total_amount,'NGN','requested','flutterwave','marketplace-refund:'||p_dispute_id::text,v_admin)
  returning * into v_refund;
  update public.marketplace_orders set payout_status='blocked',protection_status='refund_pending',updated_at=now() where id=v_order.id;
  return jsonb_build_object('success',true,'refund_id',v_refund.id,'status',v_refund.status,'already_exists',false);
end;
$$;

revoke all on function public.admin_create_marketplace_refund_request(uuid) from public,anon;
grant execute on function public.admin_create_marketplace_refund_request(uuid) to authenticated;

commit;
