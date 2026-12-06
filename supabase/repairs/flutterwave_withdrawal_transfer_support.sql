-- NAIJA TASK: secure Flutterwave transfer tracking for approved Tasker withdrawals.
-- Applied to the live project on 2026-12-06.
-- The payout-attempt table is backend-only; Edge Functions access it with service_role.
begin;

create table if not exists public.flutterwave_withdrawal_transfers (
  id uuid primary key default gen_random_uuid(),
  withdrawal_id bigint not null unique references public.withdrawals(id) on delete restrict,
  transfer_reference text not null unique,
  flw_transfer_id text,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'initiating'
    check (status in ('initiating','unknown','processing','successful','failed','review_required')),
  provider_status text,
  created_by uuid not null references auth.users(id),
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists flutterwave_withdrawal_transfers_status_idx
  on public.flutterwave_withdrawal_transfers(status, updated_at desc);

alter table public.flutterwave_withdrawal_transfers enable row level security;
revoke all on table public.flutterwave_withdrawal_transfers from anon, authenticated;
grant all on table public.flutterwave_withdrawal_transfers to service_role;

alter table public.withdrawals
  add column if not exists flutterwave_transfer_status text,
  add column if not exists flutterwave_transfer_reference text,
  add column if not exists flutterwave_transfer_id text,
  add column if not exists flutterwave_transfer_updated_at timestamptz;

create index if not exists withdrawals_flutterwave_transfer_status_idx
  on public.withdrawals(flutterwave_transfer_status)
  where flutterwave_transfer_status is not null;

commit;
