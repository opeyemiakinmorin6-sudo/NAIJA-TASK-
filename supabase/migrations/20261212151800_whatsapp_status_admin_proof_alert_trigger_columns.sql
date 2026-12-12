-- Fire Admin alerts when the second initial proof or final 24-hour proof is added.
drop trigger if exists trg_nt_whatsapp_status_admin_activity on public.whatsapp_status_submissions;
create trigger trg_nt_whatsapp_status_admin_activity
after insert or update of proof2_path, proof3_path, afternoon_submitted_at, night_submitted_at, status
on public.whatsapp_status_submissions
for each row execute function public.nt_notify_whatsapp_status_admin_activity();
