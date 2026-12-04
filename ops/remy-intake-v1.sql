create or replace function public.hana_remy_intake_v1(p_hex text,p_dry_run boolean default true) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v jsonb; own uuid; pid uuid; vid uuid; ext text; mid text; title text; route text; assignee text; req uuid; res jsonb; t uuid; created jsonb; priority int; due timestamptz;
begin
 if p_hex is null or length(p_hex)>24000 or p_hex !~ '^[0-9a-fA-F]+$' or length(p_hex)%2<>0 then raise exception 'invalid_payload'; end if;
 v:=convert_from(decode(p_hex,'hex'),'UTF8')::jsonb;
 if jsonb_typeof(v) is distinct from 'object' or exists(select 1 from jsonb_object_keys(v) k where k not in ('message_id','title','summary','next','route','priority','due')) then raise exception 'invalid_fields';end if;
 mid:=v->>'message_id';route:=v->>'route';title:=btrim(v->>'title');
 if mid is null or mid !~ '^[A-Za-z0-9_-]{1,128}$' or title is null or length(title) not between 1 and 85 or coalesce(length(btrim(v->>'summary')),0) not between 1 and 900 or coalesce(length(btrim(v->>'next')),0) not between 1 and 500 or route is null or route not in ('HANA FOCUS','AI BOARD','Social Editor','R&D') then raise exception 'invalid_intake';end if;
 priority:=coalesce((v->>'priority')::int,2);if priority not between 1 and 3 then raise exception 'invalid_priority';end if;
 if coalesce(v->>'due','')<>'' then if v->>'due' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid_due';end if;due:=((v->>'due')||'T23:59:59+08:00')::timestamptz;end if;
 if (select count(*) from auth.users where deleted_at is null and raw_app_meta_data->>'hana_office_access'='true')<>1 then raise exception 'owner_not_unique';end if;
 select id into own from auth.users where deleted_at is null and raw_app_meta_data->>'hana_office_access'='true';
 if not public.hana_focus_allowed(own) then raise exception 'office_access_required';end if;
 assignee:=case route when 'Social Editor' then 'Brand Strategist' else 'Project Manager' end;
 if p_dry_run is distinct from false then return jsonb_build_object('status','dry_run','route',route,'assigned_role',assignee,'external_agent_started',false);end if;
 perform pg_advisory_xact_lock(hashtextextended(own::text,82));
 ext:='remy-gmail-v1:'||mid;
 select task_id into t from public.hana_external_ids where owner_id=own and provider='manual' and external_id=ext;
 if found then return jsonb_build_object('status','duplicate','task_id',t,'external_agent_started',false);end if;
 select id,active_version_id into pid,vid from public.hana_projects where owner_id=own and workspace='work' and external_id='remy-inbox-v1';
 if not found then
  created:=public.hana_focus_bootstrap(own,jsonb_build_object('name','Remy 收件匣','legacy_name','Remy 收件匣','workspace','work','external_id','remy-inbox-v1','version',jsonb_build_object('label','V1','version_date','2026-12-03','included_terms','[]'::jsonb,'excluded_terms','[]'::jsonb,'contract',jsonb_build_object('client_approved',false)),'documents','[]'::jsonb),md5('remy-inbox-v1:'||own::text)::uuid);
  select id,active_version_id into pid,vid from public.hana_projects where owner_id=own and workspace='work' and external_id='remy-inbox-v1';
 end if;
 if pid is null or vid is null then raise exception 'inbox_not_configured';end if;
 req:=md5(ext||':'||own::text)::uuid;
 res:=public.hana_focus_import(own,pid,vid,jsonb_build_array(jsonb_build_object('external_id',ext,'title','[Remy '||substr(md5(mid),1,12)||'] '||title,'brief','分流目的：'||route||E'\n摘要：'||(v->>'summary')||E'\n下一步：'||(v->>'next')||E'\n需本人核對，尚未執行。','work_state','todo','priority',priority,'assigned_role',assignee,'due_at',due,'source_payload',jsonb_build_object('source','remy_gmail','message_id',mid,'route',route,'next',v->>'next','review_required',true))), 'manual',req,null);
 select task_id into t from public.hana_external_ids where owner_id=own and provider='manual' and external_id=ext;
 return jsonb_build_object('status',case when t is not null then 'imported' else 'review_conflict' end,'task_id',t,'assigned_role',assignee,'route',route,'result',res,'external_agent_started',false);
end $$;
revoke all on function public.hana_remy_intake_v1(text,boolean) from public,anon,authenticated;
grant execute on function public.hana_remy_intake_v1(text,boolean) to service_role;