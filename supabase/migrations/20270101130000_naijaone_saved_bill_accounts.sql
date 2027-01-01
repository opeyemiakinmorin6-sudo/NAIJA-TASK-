create table if not exists public.naijaone_saved_bill_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('electricity','tv','education')),
  provider_name text not null,
  service_id text not null,
  customer_identifier text not null,
  meter_type text not null default '',
  customer_phone text,
  customer_name text,
  last_product_name text,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint naijaone_saved_bill_accounts_unique unique(user_id,service_id,customer_identifier,meter_type)
);
alter table public.naijaone_saved_bill_accounts alter column meter_type set default '';
update public.naijaone_saved_bill_accounts set meter_type='' where meter_type is null;
alter table public.naijaone_saved_bill_accounts alter column meter_type set not null;
alter table public.naijaone_saved_bill_accounts enable row level security;
revoke all on public.naijaone_saved_bill_accounts from anon, authenticated;
grant all on public.naijaone_saved_bill_accounts to service_role;