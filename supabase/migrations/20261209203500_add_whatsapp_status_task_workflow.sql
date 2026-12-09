-- WhatsApp Status task workflow. Admin controls tasks and reviews; Taskers submit their own proofs.
create table if not exists public.whatsapp_status_tasks (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(btrim(title)) between 3 and 140),
 category text not null default 'WhatsApp Status' check(category='WhatsApp Status'),
 poster_path text not null, description text not null, caption text not null,
 duration_hours integer not null default 24 check(duration_hours=24),
 reward numeric(12,2) not null check(reward>0),
 status text not null default 'active' check(status in ('active','paused','deleted')),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.whatsapp_status_submissions (
 id uuid primary key default gen_random_uuid(),
 task_id uuid not null references public.whatsapp_status_tasks(id),
 user_id uuid not null references auth.users(id),
 proof1_path text not null, proof1_submitted_at timestamptz not null default now(),
 proof2_path text, proof2_submitted_at timestamptz,
 proof3_path text, proof3_submitted_at timestamptz,
 whatsapp_display_name text, views_count integer, posted_link text,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 rejection_reason text, reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
 reward_paid_at timestamptz, created_at timestamptz not null default now(),
 unique(task_id,user_id), check(views_count is null or views_count>=0)
);
create index if not exists whatsapp_status_tasks_status_created_idx on public.whatsapp_status_tasks(status,created_at desc);
create index if not exists whatsapp_status_submissions_user_created_idx on public.whatsapp_status_submissions(user_id,created_at desc);
create index if not exists whatsapp_status_submissions_task_status_idx on public.whatsapp_status_submissions(task_id,status);
alter table public.whatsapp_status_tasks enable row level security;
alter table public.whatsapp_status_submissions enable row level security;

create policy "WhatsApp status tasks visible to taskers and admins" on public.whatsapp_status_tasks for select to authenticated using (
 (status<>'deleted' and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='tasker'))
 or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)
);
create policy "WhatsApp status admins manage tasks" on public.whatsapp_status_tasks for all to authenticated using (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)
) with check (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)
);
create policy "WhatsApp status taskers read own submissions" on public.whatsapp_status_submissions for select to authenticated using (
 user_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)
);
create policy "WhatsApp status taskers submit own proof" on public.whatsapp_status_submissions for insert to authenticated with check (
 user_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='tasker')
 and exists(select 1 from public.whatsapp_status_tasks t where t.id=task_id and t.status='active')
);
create policy "WhatsApp status taskers update own pending proof" on public.whatsapp_status_submissions for update to authenticated using (
 user_id=auth.uid() and status='pending' and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='tasker')
) with check (user_id=auth.uid() and status='pending' and (proof2_path is null or proof2_submitted_at>=proof1_submitted_at+interval '24 hours'));
create policy "WhatsApp status admins review submissions" on public.whatsapp_status_submissions for update to authenticated using (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)
) with check (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('whatsapp-status-proofs','whatsapp-status-proofs',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do update set public=false,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;
create policy "WhatsApp status taskers upload own files" on storage.objects for insert to authenticated with check(
 bucket_id='whatsapp-status-proofs' and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='tasker')
);
create policy "WhatsApp status admins upload files" on storage.objects for insert to authenticated with check(
 bucket_id='whatsapp-status-proofs' and (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true))
);
create policy "WhatsApp status owners and admins read files" on storage.objects for select to authenticated using(
 bucket_id='whatsapp-status-proofs' and ((storage.foldername(name))[1]=auth.uid()::text
 or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true))
);
create policy "WhatsApp status admins delete files" on storage.objects for delete to authenticated using(
 bucket_id='whatsapp-status-proofs' and (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true))
);

create or replace function public.guard_whatsapp_status_tasker_proof_update()
returns trigger language plpgsql set search_path=public as $$
declare v_admin boolean;
begin
 select (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)) into v_admin;
 if coalesce(v_admin,false) then return new; end if;
 if auth.uid() is distinct from old.user_id or old.status<>'pending' then raise exception 'You cannot change this submission'; end if;
 if new.user_id is distinct from old.user_id or new.task_id is distinct from old.task_id
 or new.proof1_path is distinct from old.proof1_path or new.proof1_submitted_at is distinct from old.proof1_submitted_at
 or new.status is distinct from old.status or new.reviewed_by is distinct from old.reviewed_by
 or new.reviewed_at is distinct from old.reviewed_at or new.reward_paid_at is distinct from old.reward_paid_at
 or new.rejection_reason is distinct from old.rejection_reason
 or new.whatsapp_display_name is distinct from old.whatsapp_display_name
 or new.posted_link is distinct from old.posted_link then raise exception 'Protected submission fields cannot be changed'; end if;
 if new.proof2_path is distinct from old.proof2_path then
  if old.proof2_path is not null then raise exception 'Proof 2 has already been submitted'; end if;
  if now()<old.proof1_submitted_at+interval '24 hours' then raise exception 'Proof 2 can only be submitted after 24 hours'; end if;
  if new.proof2_path is null then raise exception 'Proof 2 file is required'; end if;
  new.proof2_submitted_at:=now();
  if new.views_count is null or new.views_count<0 then raise exception 'A valid views count is required with Proof 2'; end if;
 elsif new.views_count is distinct from old.views_count then
  raise exception 'Views count can only be submitted together with Proof 2';
 else new.proof2_submitted_at:=old.proof2_submitted_at; end if;
 if new.proof3_path is distinct from old.proof3_path then
  if old.proof3_path is not null then raise exception 'Proof 3 has already been submitted'; end if;
  if new.proof3_path is null then raise exception 'Proof 3 file is required'; end if;
  new.proof3_submitted_at:=now();
 else new.proof3_submitted_at:=old.proof3_submitted_at; end if;
 return new;
end $$;
create trigger trg_guard_whatsapp_status_tasker_proof_update before update on public.whatsapp_status_submissions
for each row execute function public.guard_whatsapp_status_tasker_proof_update();
revoke all on function public.guard_whatsapp_status_tasker_proof_update() from public,anon,authenticated;

create or replace function public.review_whatsapp_status_submission(p_submission_id uuid,p_decision text,p_rejection_reason text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_admin boolean; v_sub public.whatsapp_status_submissions%rowtype; v_reward numeric(12,2); v_before numeric(12,2);
begin
 select (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
 or exists(select 1 from public.admin_users a where a.user_id=auth.uid() and a.active=true)) into v_admin;
 if auth.uid() is null or not coalesce(v_admin,false) then raise exception 'Administrator access required'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
 select * into v_sub from public.whatsapp_status_submissions where id=p_submission_id for update;
 if not found then raise exception 'Submission not found'; end if;
 if v_sub.status<>'pending' then raise exception 'Submission has already been reviewed'; end if;
 if p_decision='approved' then
  if v_sub.proof2_path is null or v_sub.proof3_path is null or v_sub.proof2_submitted_at< v_sub.proof1_submitted_at+interval '24 hours' then raise exception 'All three proofs are required and proof 2 must be at least 24 hours after proof 1'; end if;
  select reward into v_reward from public.whatsapp_status_tasks where id=v_sub.task_id;
  if v_reward is null then raise exception 'Task reward is unavailable'; end if;
  select coalesce(balance,0) into v_before from public.profiles where id=v_sub.user_id for update;
  update public.profiles set balance=coalesce(balance,0)+v_reward where id=v_sub.user_id;
  insert into public.wallet_ledger(user_id,amount,transaction_type,description,reference_id,balance_before,balance_after)
  values(v_sub.user_id,v_reward,'credit','WhatsApp Status task reward','whatsapp-status:'||v_sub.id::text,v_before,v_before+v_reward);
  insert into public.wallet_transactions(user_id,type,amount,description,reference,status)
  values(v_sub.user_id,'credit',v_reward,'WhatsApp Status task reward','whatsapp-status:'||v_sub.id::text,'completed');
  update public.whatsapp_status_submissions set status='approved',reviewed_by=auth.uid(),reviewed_at=now(),reward_paid_at=now(),rejection_reason=null where id=p_submission_id;
 else
  if nullif(btrim(p_rejection_reason),'') is null then raise exception 'A rejection reason is required'; end if;
  update public.whatsapp_status_submissions set status='rejected',rejection_reason=left(btrim(p_rejection_reason),500),reviewed_by=auth.uid(),reviewed_at=now() where id=p_submission_id;
 end if;
 return jsonb_build_object('success',true,'status',p_decision,'reward',case when p_decision='approved' then v_reward else 0 end);
end $$;
revoke all on function public.review_whatsapp_status_submission(uuid,text,text) from public,anon;
grant execute on function public.review_whatsapp_status_submission(uuid,text,text) to authenticated;
