-- NAIJA TASK: allow authenticated Admin accounts to create tasks through
-- the same secure Poster task-creation pipeline. Normal Poster checks,
-- pricing, slots, target-link validation, payment status and moderation remain.
create or replace function public.create_poster_task(p_task jsonb)
returns public.tasks
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_task public.tasks;
  v_min_slots integer := 10;
  v_slots integer;
  v_reward numeric;
  v_kind text;
  v_promotion text;
  v_business_enabled boolean := true;
  v_title text;
  v_description text;
  v_target text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role,'')) in ('task_poster','poster','admin')
  ) and not exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid() and a.active is true
  ) then
    raise exception 'Only an approved Poster or Admin account can create tasks.';
  end if;

  if p_task is null or jsonb_typeof(p_task) <> 'object' then raise exception 'Invalid task details'; end if;

  select greatest(10, coalesce(minimum_poster_task_slots,10)),
         coalesce(business_job_enabled,true)
    into v_min_slots, v_business_enabled
  from public.platform_settings
  order by id
  limit 1;

  v_min_slots := greatest(10, coalesce(v_min_slots,10));
  v_title := nullif(btrim(p_task->>'title'),'');
  v_description := nullif(btrim(p_task->>'description'),'');
  v_target := nullif(btrim(p_task->>'task_link'),'');

  if v_title is null then raise exception 'Please enter a task title'; end if;
  if v_description is null then raise exception 'Please enter task instructions'; end if;

  begin v_slots := (p_task->>'slots')::integer;
  exception when others then raise exception 'Task quantity must be a valid whole number'; end;

  if v_slots is null or v_slots < v_min_slots then
    raise exception 'This task requires at least % slots. Please increase the task quantity.', v_min_slots;
  end if;

  begin v_reward := (p_task->>'reward')::numeric;
  exception when others then raise exception 'Reward must be a valid number'; end;

  if v_reward is null or v_reward <= 0 then raise exception 'Reward per worker must be greater than zero'; end;

  v_kind := coalesce(nullif(p_task->>'task_kind',''),'normal_task');
  if v_kind not in ('normal_task','business_job') then raise exception 'Invalid job type'; end if;
  if v_kind = 'business_job' and not coalesce(v_business_enabled,true) then
    raise exception 'Business Job posting is currently disabled by NAIJA TASK.';
  end if;
  if v_kind = 'normal_task' and v_target is null then raise exception 'A target link is required for social tasks'; end if;

  if v_target is not null and (
    v_target !~* '^https?://[^[:space:]/?#]+([/?#][^[:space:]]*)?$'
    or split_part(split_part(v_target, '://', 2), '/', 1) like '%@%'
    or v_target ~ '[[:space:]]'
  ) then
    raise exception 'Target link must be a valid http:// or https:// web address without embedded login details';
  end if;

  if v_target is not null and lower(split_part(split_part(v_target, '://', 2), '/', 1)) in ('localhost','127.0.0.1','[::1]') then
    raise exception 'A local device address cannot be used as a task target';
  end if;

  v_promotion := coalesce(nullif(p_task->>'promotion_tier',''),'none');
  if v_promotion not in ('none','fast','priority') then raise exception 'Invalid promotion option'; end if;
  if v_kind = 'business_job' and coalesce(nullif(p_task->'business_details'->>'business_name',''),'') = '' then
    raise exception 'Business name is required';
  end if;

  insert into public.tasks (
    title, description, reward, slots, task_type, task_link, copy_text,
    proof_type, proof_required, upload_required, required_proof,
    created_by, requirements, active, status, task_kind,
    business_details, promotion_tier
  )
  values (
    v_title, v_description, v_reward, v_slots,
    nullif(p_task->>'task_type',''), v_target,
    nullif(p_task->>'copy_text',''),
    case when v_kind='normal_task' then 'image' else 'text' end,
    true, (v_kind='normal_task'),
    case when v_kind='normal_task'
      then 'Upload a clear screenshot showing the requested action completed on the exact target account or profile.'
      else null end,
    auth.uid(), coalesce(p_task->'requirements','[]'::jsonb),
    false, 'PAYMENT_REQUIRED', v_kind,
    coalesce(p_task->'business_details','{}'::jsonb), v_promotion
  )
  returning * into v_task;

  return v_task;
end;
$function$;

create or replace function public.create_poster_task_secure(p_task jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_task public.tasks;
begin
  if auth.uid() is null then raise exception 'Authentication required.'; end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role,'')) in ('task_poster','poster','admin')
  ) and not exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid() and a.active is true
  ) then
    raise exception 'Only a registered Poster or Admin can create tasks.';
  end if;

  v_task := public.create_poster_task(p_task);

  return jsonb_build_object(
    'id',v_task.id,
    'title',v_task.title,
    'slots',v_task.slots,
    'status',v_task.status,
    'payment_status',v_task.payment_status,
    'total_funding_required',v_task.total_funding_required,
    'task_kind',v_task.task_kind
  );
end;
$function$;