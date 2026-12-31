create table if not exists public.airtime_data_payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  product_id uuid not null references public.airtime_data_products(id) on delete restrict,
  phone_number text not null,
  order_type text not null check (order_type in ('airtime','data')),
  provider_amount numeric(12,2) not null check (provider_amount > 0),
  total_amount numeric(12,2) not null check (total_amount > 0),
  markup_amount numeric(12,2) not null check (markup_amount >= 0),
  currency text not null default 'NGN' check (currency='NGN'),
  tx_ref text not null unique,
  request_id text not null unique,
  status text not null default 'pending',
  provider_status text,
  provider_transaction_id text,
  checkout_url text,
  order_id uuid references public.airtime_data_orders(id) on delete restrict,
  provider_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  fulfilled_at timestamptz
);
create index if not exists airtime_data_payment_intents_user_created_idx
  on public.airtime_data_payment_intents(user_id, created_at desc);
alter table public.airtime_data_payment_intents enable row level security;
revoke all on public.airtime_data_payment_intents from anon, authenticated;
grant all on public.airtime_data_payment_intents to service_role;

create or replace function public.create_airtime_data_order_from_payment(p_tx_ref text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_intent public.airtime_data_payment_intents%rowtype;
  v_product public.airtime_data_products%rowtype;
  v_order_id uuid;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'Trusted server authorization required.';
  end if;
  select * into v_intent
    from public.airtime_data_payment_intents
    where tx_ref = p_tx_ref
    for update;
  if not found then raise exception 'Payment intent not found.'; end if;
  if v_intent.order_id is not null then
    return jsonb_build_object('order_id', v_intent.order_id, 'status', v_intent.status, 'already_created', true);
  end if;
  if v_intent.status not in ('paid','fulfilling') then
    raise exception 'Payment has not been verified.';
  end if;
  select * into v_product
    from public.airtime_data_products
    where id = v_intent.product_id and active = true
    for share;
  if not found then raise exception 'The selected service is no longer available; payment requires review.'; end if;
  if lower(coalesce(v_product.product_type,v_product.type)) <> v_intent.order_type then
    raise exception 'The selected service type does not match the payment.';
  end if;
  insert into public.airtime_data_orders
    (user_id, product_id, phone_number, network, amount, status, service_id,
     variation_code, order_type, request_id, wallet_debit, product_name,
     wallet_source, provider_amount, pricing_markup)
  values
    (v_intent.user_id, v_product.id, v_intent.phone_number, v_product.network,
     v_intent.total_amount, 'processing', v_product.service_id,
     v_product.variation_code, v_intent.order_type, v_intent.request_id,
     0, v_product.name, 'flutterwave', v_intent.provider_amount, v_intent.markup_amount)
  returning id into v_order_id;
  update public.airtime_data_payment_intents
    set order_id = v_order_id, status = 'fulfilling', updated_at = now()
    where id = v_intent.id;
  return jsonb_build_object('order_id', v_order_id, 'status', 'fulfilling', 'already_created', false);
end;
$$;
revoke all on function public.create_airtime_data_order_from_payment(text) from public, anon, authenticated;
grant execute on function public.create_airtime_data_order_from_payment(text) to service_role;
