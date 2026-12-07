-- Route Admin notification inserts through the same authenticated Web Push sender as member notifications.
-- Admin subscriptions are stored per authenticated admin in nt_push_subscriptions.
create or replace function public.nt_dispatch_member_web_push()
returns trigger
language plpgsql
security definer
set search_path = public, vault, net, pg_temp
as $function$
declare
  push_secret text;
begin
  select decrypted_secret into push_secret
  from vault.decrypted_secrets
  where name = 'nt_push_webhook_secret'
  limit 1;
  if coalesce(push_secret, '') = '' then
    return new;
  end if;
  perform net.http_post(
    url := 'https://jwakveeiynpakunwjzkj.supabase.co/functions/v1/nt-send-web-push',
    body := jsonb_build_object(
      'notification_id', new.id,
      'source', tg_table_name
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-nt-push-secret', push_secret
    ),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'NAIJA TASK push dispatch failed for %: %', tg_table_name, sqlerrm;
  return new;
end;
$function$;

drop trigger if exists nt_admin_notifications_web_push_dispatch on public.admin_notifications;
create trigger nt_admin_notifications_web_push_dispatch
after insert on public.admin_notifications
for each row execute function public.nt_dispatch_member_web_push();
