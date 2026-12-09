-- Strengthen NAIJA TASK social account monitoring and invalidate OCR-only ownership approvals.
-- OCR can match text in a screenshot, but it cannot establish control of a social account.

with affected as (
  update public.social_accounts
  set verification_status = 'revoked',
      verified_at = null,
      ownership_verified_at = null,
      reverify_required = true,
      verification_details = coalesce(verification_details, '{}'::jsonb)
        || jsonb_build_object(
          'ownership_confirmed', false,
          'legacy_ocr_approval_invalidated_at', now(),
          'legacy_ocr_approval_invalidated_reason', 'OCR text matching is not proof of account ownership',
          'previous_review_method', verification_details->>'review_method'
        ),
      updated_at = now()
  where platform <> 'website'
    and verification_status = 'verified'
    and ownership_verified_at is not null
    and (
      verification_details->>'review_method' in ('ocr_exact_match_auto', 'profile_picture_username_match_auto')
      or verification_details->>'profile_picture_auto_approved' = 'true'
    )
  returning id, user_id, platform, normalized_identifier, username, verification_details
)
insert into public.social_account_events
  (user_id, social_account_id, platform, event_type, old_identifier, new_identifier, details)
select
  user_id, id, platform, 'legacy_ocr_approval_invalidated',
  coalesce(normalized_identifier, username),
  coalesce(normalized_identifier, username),
  jsonb_build_object(
    'reason', 'OCR text match does not prove ownership',
    'previous_review_method', verification_details->>'previous_review_method',
    'reverify_required', true
  )
from affected;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'naijatask-social-account-monitor') then
    perform cron.unschedule('naijatask-social-account-monitor');
  end if;

  perform cron.schedule(
    'naijatask-social-account-monitor',
    '*/2 * * * *',
    $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name='project_url') || '/functions/v1/social-account-verification',
        headers := jsonb_build_object(
          'Content-Type','application/json',
          'apikey',(select decrypted_secret from vault.decrypted_secrets where name='social_monitor_apikey'),
          'x-naijatask-monitor-token',(select decrypted_secret from vault.decrypted_secrets where name='social_monitor_token')
        ),
        body := jsonb_build_object('action','monitor_public_accounts'),
        timeout_milliseconds := 45000
      );
    $job$
  );
end;
$$;
