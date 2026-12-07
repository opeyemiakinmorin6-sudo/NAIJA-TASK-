-- NAIJA TASK member background Web Push delivery.
-- VAPID and webhook credentials are stored separately in Supabase Vault and
-- must never be committed to this repository.
create table if not exists public.nt_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  expiration_time timestamptz,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, endpoint)
);
create index if not exists nt_push_subscriptions_user_id_idx on public.nt_push_subscriptions(user_id);
alter table public.nt_push_subscriptions enable row level security;
drop policy if exists nt_push_subscriptions_select_own on public.nt_push_subscriptions;
create policy nt_push_subscriptions_select_own on public.nt_push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists nt_push_subscriptions_insert_own on public.nt_push_subscriptions;
create policy nt_push_subscriptions_insert_own on public.nt_push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists nt_push_subscriptions_update_own on public.nt_push_subscriptions;
create policy nt_push_subscriptions_update_own on public.nt_push_subscriptions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists nt_push_subscriptions_delete_own on public.nt_push_subscriptions;
create policy nt_push_subscriptions_delete_own on public.nt_push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.nt_push_subscriptions to authenticated;
revoke all on public.nt_push_subscriptions from anon;

create or replace function public.nt_get_web_push_config()
returns jsonb
language sql
security definer
set search_path = public, vault, pg_temp
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name in ('nt_vapid_private_key','nt_vapid_public_key','nt_push_webhook_secret','nt_vapid_subject');
$$;
revoke all on function public.nt_get_web_push_config() from public, anon, authenticated;
grant execute on function public.nt_get_web_push_config() to service_role;

create or replace function public.nt_dispatch_member_web_push()
returns trigger
language plpgsql
security definer
set search_path = public, vault, net, pg_temp
as $$
declare
  push_secret text;
begin
  select decrypted_secret into push_secret
  from vault.decrypted_secrets
  where name = 'nt_push_webhook_secret'
  limit 1;
  if coalesce(push_secret, '') = '' then return new; end if;
  perform net.http_post(
    url := 'https://jwakveeiynpakunwjzkj.supabase.co/functions/v1/nt-send-web-push',
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nt-push-secret', push_secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'NAIJA TASK push dispatch failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.nt_dispatch_member_web_push() from public, anon, authenticated;
drop trigger if exists nt_notifications_web_push_dispatch on public.notifications;
create trigger nt_notifications_web_push_dispatch after insert on public.notifications
for each row execute function public.nt_dispatch_member_web_push();
