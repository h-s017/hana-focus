-- Remy automatic INTERNAL draft execution only; existing Focus task/run/review tables.
create or replace function public.hana_remy_claim_v1() returns jsonb
language plpgsql security invoker set search_path='' as $$
declare own uuid; t public.hana_tasks%rowtype; run jsonb; stale record; n integer; dest text; agent_role text;
begin
 if (select count(*) from auth.users where deleted_at is null and raw_app_meta_data->>'hana_office_access'='true')<>1 then raise exception 'owner_not_unique';end if;
 select id into own from auth.users where deleted_at is null and raw_app_meta_data->>'hana_office_access'='true';
 if not public.hana_focus_allowed(own) then raise exception 'office_access_required';end if;
 if not pg_try_advisory_xact_lock(hashtextextended(own::text,41)) then return jsonb_build_object('status','busy');end if;
 -- Recover only timed-out runs claimed by this worker; never auto-retry a failed or rejected task.
 for stale in select q.id as task_id,r.id as run_id from public.hana_tasks q join public.hana_task_runs r on r.id=q.active_run_id and r.owner_id=q.owner_id and r.task_id=q.id join public.hana_projects p on p.id=q.project_id and p.owner_id=q.owner_id where q.owner_id=own and p.external_id='remy-inbox-v1' and p.workspace='work' and q.source_payload->>'source'='remy_gmail' and q.status='running' and r.status='running' and r.created_at<now()-interval '2 hours' and exists(select 1 from public.hana_automation_events e where e.owner_id=own and e.task_id=q.id and e.run_id=r.id and e.code='remy_draft_claimed') for update of q,r skip locked loop
  perform public.hana_finish_task(own,stale.task_id,stale.run_id,null,'provider_timeout');
  insert into public.hana_automation_events(owner_id,project,task_id,run_id,code,details) select own,q.project,q.id,stale.run_id,'remy_draft_failed',jsonb_build_object('reason','lease_expired','retry','manual') from public.hana_tasks q where q.id=stale.task_id;
 end loop;
 if exists(select 1 from public.hana_tasks where owner_id=own and status='running') then return jsonb_build_object('status','busy');end if;
 select count(*) into n from public.hana_automation_events where owner_id=own and code='remy_draft_claimed' and created_at>=date_trunc('day',now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
 if n>=5 then return jsonb_build_object('status','daily_cap');end if;
 select q.* into t from public.hana_tasks q join public.hana_projects p on p.id=q.project_id and p.owner_id=q.owner_id
 where q.owner_id=own and p.workspace='work' and p.external_id='remy-inbox-v1' and q.version_id=p.active_version_id and q.source_system='manual'
 and q.source_payload->>'source'='remy_gmail' and q.source_payload->>'route' in ('HANA FOCUS','AI BOARD','Social Editor','R&D')
 and q.parent_task_id is null and q.task_kind='tracking' and q.status='queued' and q.work_state='todo' and q.scope_status in ('needs_review','in_scope') and q.record_revision=1 and cardinality(q.dependencies)=0
 and exists(select 1 from public.hana_external_ids x where x.owner_id=own and x.task_id=q.id and x.provider='manual' and x.external_id='remy-gmail-v1:'||(q.source_payload->>'message_id'))
 order by q.priority,q.due_at nulls last,q.created_at,q.id limit 1 for update of q skip locked;
 if not found then return jsonb_build_object('status','empty');end if;
 dest:=t.source_payload->>'route';
 agent_role:=case dest when 'Social Editor' then 'Brand Strategist' else 'Project Manager' end;
 -- User-authorized scope is INTERNAL drafting within the Remy inbox only, never client project approval.
 if public.hana_focus_scope(t.title,t.version_id,own)='out_of_scope' then return jsonb_build_object('status','scope_blocked');end if;
 update public.hana_tasks set scope_status='in_scope' where id=t.id and owner_id=own;
 run:=public.hana_focus_run_start(own,t.id,agent_role,gen_random_uuid());
 insert into public.hana_automation_events(owner_id,project,task_id,run_id,code,details) values(own,t.project,t.id,(run->>'run_id')::uuid,'remy_draft_claimed',jsonb_build_object('route',dest,'executor','scheduled_chatgpt_role','scope','internal_draft_only','external_delivery',false));
 return jsonb_build_object('status','claimed','task_id',t.id,'run_id',run->>'run_id','route',dest,'title',t.title,'brief',t.brief,'next',t.source_payload->>'next','due_at',t.due_at);
end $$;
revoke all on function public.hana_remy_claim_v1() from public,anon,authenticated;
grant execute on function public.hana_remy_claim_v1() to service_role;

create or replace function public.hana_remy_finish_v1(p_hex text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v jsonb; own uuid; tid uuid; rid uuid; t public.hana_tasks%rowtype; r public.hana_task_runs%rowtype; output text; err text; receipt text; dest text;
begin
 if p_hex is null or length(p_hex)>100000 or length(p_hex)%2<>0 or p_hex !~ '^[a-fA-F0-9]+$' then raise exception 'invalid_payload';end if;
 v:=convert_from(decode(p_hex,'hex'),'UTF8')::jsonb;
 if jsonb_typeof(v) is distinct from 'object' or exists(select 1 from jsonb_object_keys(v) k where k not in ('task_id','run_id','result','error')) then raise exception 'invalid_fields';end if;
 tid:=(v->>'task_id')::uuid;rid:=(v->>'run_id')::uuid;output:=btrim(v->>'result');err:=v->>'error';
 if tid is null or rid is null or (err is null and coalesce(length(output),0) not between 1 and 12000) or (err is not null and (err not in ('provider_failed','provider_timeout') or output is not null)) then raise exception 'invalid_result';end if;
 if (select count(*) from auth.users where deleted_at is null and raw_app_meta_data->>'hana_office_access'='true')<>1 then raise exception 'owner_not_unique';end if;
 select id into own from auth.users where deleted_at is null and raw_app_meta_data->>'hana_office_access'='true';
 if not public.hana_focus_allowed(own) then raise exception 'office_access_required';end if;
 select q.* into t from public.hana_tasks q join public.hana_projects p on p.id=q.project_id and p.owner_id=q.owner_id where q.id=tid and q.owner_id=own and p.external_id='remy-inbox-v1' and p.workspace='work' and q.version_id=p.active_version_id and q.source_payload->>'source'='remy_gmail' and q.scope_status='in_scope' and q.parent_task_id is null for update of q;
 if not found then raise exception 'task_not_allowed';end if;
 select * into r from public.hana_task_runs where id=rid and task_id=tid and owner_id=own for update;
 if not found or not exists(select 1 from public.hana_automation_events where owner_id=own and task_id=tid and run_id=rid and code='remy_draft_claimed') then raise exception 'run_not_allowed';end if;
 dest:=t.source_payload->>'route';
 if err is null then output:='【'||dest||'｜排程角色分析草稿・待本人審核】'||E'\n'||output;end if;
 if r.status<>'running' then
  if (r.status='review' and err is null and r.result=output) or (r.status='failed' and r.error_code=err) then return jsonb_build_object('status',r.status,'duplicate',true,'task_id',tid,'run_id',rid,'external_delivery',false);end if;
  raise exception 'run_conflict';
 end if;
 if t.status<>'running' or t.active_run_id is distinct from rid then raise exception 'state_conflict';end if;
 receipt:=public.hana_finish_task(own,tid,rid,output,err);
 insert into public.hana_automation_events(owner_id,project,task_id,run_id,code,details) values(own,t.project,tid,rid,case receipt when 'review' then 'remy_draft_ready' else 'remy_draft_failed' end,jsonb_build_object('route',dest,'executor','scheduled_chatgpt_role','error',err,'external_delivery',false));
 return jsonb_build_object('status',receipt,'task_id',tid,'run_id',rid,'external_delivery',false);
end $$;
revoke all on function public.hana_remy_finish_v1(text) from public,anon,authenticated;
grant execute on function public.hana_remy_finish_v1(text) to service_role;