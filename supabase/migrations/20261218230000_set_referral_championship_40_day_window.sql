-- Align the NAIJA TASK Referral Championship to the approved 40-day season.
-- Nigeria time: 20 Dec 2026 00:00 through 29 Jan 2027 00:00 (40 full days).
update private.referral_championship_config
set starts_at = '2026-12-19 23:00:00+00'::timestamptz,
    ends_at = '2027-01-28 23:00:00+00'::timestamptz,
    status = 'scheduled',
    updated_at = now()
where id = true
  and tournament_key = 'christmas_new_year_2026_27';
