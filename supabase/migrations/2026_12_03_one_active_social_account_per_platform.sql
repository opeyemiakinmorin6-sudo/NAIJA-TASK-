create unique index if not exists social_accounts_one_active_per_user_platform
on public.social_accounts (user_id, platform)
where verification_status in ('pending','verified') and reverify_required = false;
