create table if not exists public.naijaone_bill_direct_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.naijaone_bill_orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  tx_ref text not null unique,
  provider_transaction_id text unique,
  status text not null default 'pending' check (status in ('pending','successful','failed','refund_review','refunded','review_required')),
  provider_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.naijaone_bill_direct_payments enable row level security;
revoke all on public.naijaone_bill_direct_payments from anon, authenticated;
grant all on public.naijaone_bill_direct_payments to service_role;
