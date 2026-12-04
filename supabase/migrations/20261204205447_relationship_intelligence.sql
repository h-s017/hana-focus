begin;

create table public.hana_relationship_strategies (
  id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null, body text not null, source_run_id uuid,
  approved_at timestamptz not null default now(), unique(owner_id,id)
);
create table public.hana_relationship_contacts (
  id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null, profile jsonb not null default '{}', roles text[] not null default '{}',
  status text not null default '待整理', followup_at date,
  revision integer not null default 1, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique(owner_id,id)
);
create table public.hana_relationship_organizations (
  id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null, profile jsonb not null default '{}', status text not null default '待整理',
  revision integer not null default 1, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique(owner_id,id)
);
create table public.hana_relationship_affiliations (
  owner_id uuid not null, contact_id uuid not null, organization_id uuid not null,
  title text not null default '', created_at timestamptz not null default now(),
  primary key(owner_id,contact_id,organization_id),
  foreign key(owner_id,contact_id) references public.hana_relationship_contacts(owner_id,id) on delete cascade,
  foreign key(owner_id,organization_id) references public.hana_relationship_organizations(owner_id,id) on delete cascade
);
create table public.hana_relationship_intakes (
  id uuid primary key, owner_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid, organization_id uuid, title text not null, kind text not null,
  occurred_on date not null, source_text text not null default '', minutes integer check(minutes>=0),
  public_source jsonb,
  expected_attachments integer not null check(expected_attachments between 0 and 8),
  state text not null default 'awaiting_confirmation' check(state in ('awaiting_confirmation','confirmed','deleting')),
  retain_until date, confirmation_at timestamptz, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique(owner_id,id),
  foreign key(owner_id,contact_id) references public.hana_relationship_contacts(owner_id,id),
  foreign key(owner_id,organization_id) references public.hana_relationship_organizations(owner_id,id)
);
create table public.hana_relationship_attachments (
  id uuid primary key, owner_id uuid not null, intake_id uuid not null,
  filename text not null, media_type text not null, bytes integer not null,
  file_hash text not null, object_path text not null unique,
  upload_token uuid, lease_until timestamptz, created_at timestamptz not null default now(), stored_at timestamptz,
  foreign key(owner_id,intake_id) references public.hana_relationship_intakes(owner_id,id) on delete cascade
);
create table public.hana_relationship_jobs (
  id uuid primary key, owner_id uuid not null, intake_id uuid not null,
  purpose text not null check(purpose in ('identify','analyze','meeting_before','meeting_after')),
  state text not null check(state in ('queued','processing','awaiting_confirmation','completed','failed','cancelled')),
  model text not null, rules_version text not null, strategy_id uuid, attempt_token uuid,
  lease_until timestamptz, attempts integer not null default 0, error_code text,
  result jsonb, consent jsonb not null, created_at timestamptz not null default now(), finished_at timestamptz,
  foreign key(owner_id,intake_id) references public.hana_relationship_intakes(owner_id,id) on delete cascade,
  foreign key(owner_id,strategy_id) references public.hana_relationship_strategies(owner_id,id)
);
create unique index hana_relationship_active_job on public.hana_relationship_jobs(owner_id,intake_id)
  where state in ('queued','processing');
create table public.hana_relationship_assessments (
  id uuid primary key references public.hana_relationship_jobs(id) on delete cascade,
  owner_id uuid not null, intake_id uuid not null, strategy_id uuid not null,
  purpose text not null, report jsonb not null, created_at timestamptz not null default now(),
  foreign key(owner_id,intake_id) references public.hana_relationship_intakes(owner_id,id) on delete cascade,
  foreign key(owner_id,strategy_id) references public.hana_relationship_strategies(owner_id,id)
);
create table public.hana_relationship_reviews (
  id uuid primary key, owner_id uuid not null, intake_id uuid not null,
  assessment_id uuid not null references public.hana_relationship_assessments(id) on delete cascade,
  decision text not null check(decision in ('已核對','需補充','確認事實')),
  note text not null, created_at timestamptz not null default now(),
  foreign key(owner_id,intake_id) references public.hana_relationship_intakes(owner_id,id) on delete cascade
);
create index hana_relationship_review_version on public.hana_relationship_reviews(owner_id,assessment_id,created_at desc);
create table public.hana_relationship_commitments (
  id uuid primary key, owner_id uuid not null, intake_id uuid not null,
  provided_by text not null, title text not null, promised_on date not null, due_on date,
  acceptance text not null, completion_evidence text not null default '', next_action text not null default '',
  kind text not null, status text not null, revision integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(owner_id,intake_id) references public.hana_relationship_intakes(owner_id,id) on delete cascade
);
create table public.hana_relationship_handoffs (
  id uuid primary key, owner_id uuid not null, intake_id uuid not null,
  task_id uuid not null, opportunity_id uuid references public.hana_business_opportunities(id) on delete set null,
  center text not null, created_at timestamptz not null default now(),
  foreign key(owner_id,intake_id) references public.hana_relationship_intakes(owner_id,id) on delete cascade,
  foreign key(owner_id,task_id) references public.hana_tasks(owner_id,id) on delete cascade
);
create table public.hana_relationship_audit (
  id bigint generated always as identity primary key, owner_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid, event text not null, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index hana_relationship_contact_name on public.hana_relationship_contacts(owner_id,lower(name));
create index hana_relationship_organization_name on public.hana_relationship_organizations(owner_id,lower(name));
create index hana_relationship_intake_contact on public.hana_relationship_intakes(owner_id,contact_id,occurred_on desc);
create index hana_relationship_intake_org on public.hana_relationship_intakes(owner_id,organization_id,occurred_on desc);
create index hana_relationship_job_history on public.hana_relationship_jobs(owner_id,intake_id,created_at desc);
create index hana_relationship_due_commitment on public.hana_relationship_commitments(owner_id,due_on);
create index hana_relationship_audit_lookup on public.hana_relationship_audit(owner_id,subject_id,created_at desc);

do $$
declare name text;
begin
  foreach name in array array['strategies','contacts','organizations','affiliations','intakes','attachments','jobs','assessments','reviews','commitments','handoffs','audit'] loop
    execute format('alter table public.%I enable row level security','hana_relationship_'||name);
    execute format('revoke all on public.%I from public, anon, authenticated','hana_relationship_'||name);
    execute format('grant select,insert,update,delete on public.%I to service_role','hana_relationship_'||name);
  end loop;
end $$;
grant usage,select on sequence public.hana_relationship_audit_id_seq to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hana-relationship-private','hana-relationship-private',false,4194304,
  array['text/plain','application/pdf','image/jpeg','image/png','image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword']);
-- Restrictive policies also protect this bucket from any broader permissive policies.
create policy hana_relationship_bucket_objects on storage.objects as restrictive
  for all to anon, authenticated using (bucket_id <> 'hana-relationship-private')
  with check (bucket_id <> 'hana-relationship-private');
create policy hana_relationship_bucket_config on storage.buckets as restrictive
  for all to anon, authenticated using (id <> 'hana-relationship-private')
  with check (id <> 'hana-relationship-private');

create function public.hana_relationship(p_owner uuid, p_action text, p jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  key uuid := (p->>'id')::uuid;
  parent uuid := (p->>'intake_id')::uuid;
  contact uuid := (p->>'contact_id')::uuid;
  company uuid := (p->>'organization_id')::uuid;
  token uuid;
  previous_status text;
  object_key text;
  expired boolean;
  receipt jsonb;
  source public.hana_relationship_intakes;
  job public.hana_relationship_jobs;
  attachment public.hana_relationship_attachments;
  strategy public.hana_relationship_strategies;
  project public.hana_projects;
  ref_task uuid;
  ref_opportunity uuid;
  from_at timestamptz;
  to_at timestamptz;
begin
  if not public.hana_focus_allowed(p_owner) then raise exception 'ri_forbidden'; end if;
  -- All mutations and sensitive reads use the same short owner transaction lock.
  -- Network requests execute after the transaction, guarded by expiring receipts.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hana-relationship:'||p_owner::text,0));

  if p_action='list' then
    select * into strategy
      from public.hana_relationship_strategies where owner_id=p_owner order by approved_at desc,id limit 1;
    return jsonb_build_object(
      'strategy',case when strategy.id is null then null else to_jsonb(strategy)-'owner_id'-'body' end,
      'contacts',(select coalesce(jsonb_agg(to_jsonb(x)-'owner_id'),'[]') from (select * from public.hana_relationship_contacts where owner_id=p_owner order by updated_at desc limit 501) x),
      'organizations',(select coalesce(jsonb_agg(to_jsonb(x)-'owner_id'),'[]') from (select * from public.hana_relationship_organizations where owner_id=p_owner order by updated_at desc limit 501) x),
      'affiliations',(select coalesce(jsonb_agg(to_jsonb(x)-'owner_id'),'[]') from public.hana_relationship_affiliations x where owner_id=p_owner),
      'intakes',(select coalesce(jsonb_agg(to_jsonb(x)-'source_text'-'owner_id'-'public_source'),'[]') from (select * from public.hana_relationship_intakes where owner_id=p_owner order by occurred_on desc,created_at desc limit 501) x),
      'commitments',(select coalesce(jsonb_agg(to_jsonb(c)-'owner_id'),'[]') from (select * from public.hana_relationship_commitments where owner_id=p_owner order by due_on nulls last limit 501) c),
      'jobs',(select coalesce(jsonb_agg(to_jsonb(j)-'result'-'owner_id'-'attempt_token'-'consent'),'[]') from (select * from public.hana_relationship_jobs where owner_id=p_owner order by created_at desc limit 501) j),
      'handoffs',(select coalesce(jsonb_agg(to_jsonb(h)-'owner_id'),'[]') from (select * from public.hana_relationship_handoffs where owner_id=p_owner order by created_at desc limit 501) h),
      'reviews',(select coalesce(jsonb_agg(to_jsonb(r)-'owner_id'-'note'),'[]') from (
        select distinct on (assessment_id) * from public.hana_relationship_reviews where owner_id=p_owner order by assessment_id,created_at desc,id
      ) r),
      'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name)),'[]') from public.hana_projects where owner_id=p_owner and workspace='work')
    );
  elsif p_action='brief' then
    from_at := (p->>'from')::timestamptz;
    to_at := (p->>'to')::timestamptz;
    return jsonb_build_object(
      'intakes_received',(select count(*) from public.hana_relationship_intakes where owner_id=p_owner and created_at>from_at and created_at<=to_at and state<>'deleting'),
      'awaiting_confirmation',(select count(*) from public.hana_relationship_intakes where owner_id=p_owner and state='awaiting_confirmation' and updated_at>from_at and updated_at<=to_at),
      'reports_pending_review',(select count(*) from public.hana_relationship_assessments a where a.owner_id=p_owner and a.created_at>from_at and a.created_at<=to_at
        and not exists(select 1 from public.hana_relationship_reviews r where r.owner_id=p_owner and r.assessment_id=a.id)),
      'relationship_changes',(select count(*) from public.hana_relationship_audit where owner_id=p_owner and event='status_changed' and created_at>from_at and created_at<=to_at),
      'referral_updates',(select count(*) from public.hana_relationship_intakes where owner_id=p_owner and kind='引薦' and state='confirmed' and confirmation_at>from_at and confirmation_at<=to_at),
      'reports_added',(select count(*) from public.hana_relationship_assessments where owner_id=p_owner and created_at>from_at and created_at<=to_at),
      'sales_opportunities_added',(select count(*) from public.hana_relationship_handoffs where owner_id=p_owner and opportunity_id is not null and created_at>from_at and created_at<=to_at),
      'due_commitment_ids',(select coalesce(jsonb_agg(id),'[]') from public.hana_relationship_commitments where owner_id=p_owner and status not in ('已完成','已取消') and due_on between (to_at at time zone 'Asia/Taipei')::date and
        (to_at at time zone 'Asia/Taipei')::date + case when p->>'period'='weekly' then 7 else 0 end
        and (p->>'period'='weekly' or extract(hour from to_at at time zone 'Asia/Taipei')=8)),
      'completed_commitments',(select count(*) from public.hana_relationship_commitments where owner_id=p_owner and status='已完成' and updated_at>from_at and updated_at<=to_at),
      'business_minutes',(select coalesce(sum(minutes),0) from public.hana_relationship_intakes where owner_id=p_owner and created_at>from_at and created_at<=to_at and state='confirmed')
    );
  elsif p_action='strategy' then
    if p->>'source_run_id' is not null and not exists(
      select 1 from public.hana_task_runs r where r.owner_id=p_owner and r.id=(p->>'source_run_id')::uuid and r.skill_id='corporate-strategy' and r.skill_state='approved'
    ) then raise exception 'ri_strategy_required'; end if;
    insert into public.hana_relationship_strategies(id,owner_id,title,body,source_run_id)
      values(key,p_owner,p->>'title',p->>'text',(p->>'source_run_id')::uuid)
      on conflict (id) do nothing;
    select * into strategy from public.hana_relationship_strategies s where s.owner_id=p_owner and s.id=key;
    if not found or (strategy.title,strategy.body,strategy.source_run_id) is distinct from
      (p->>'title',p->>'text',(p->>'source_run_id')::uuid) then raise exception 'ri_conflict'; end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,key,'strategy_approved');
    return to_jsonb(strategy)-'owner_id'-'body';
  elsif p_action in ('contact','organization') then
    if p_action='contact' then
      select x.status into previous_status from public.hana_relationship_contacts x where x.owner_id=p_owner and x.id=key;
      insert into public.hana_relationship_contacts as c(id,owner_id,name,profile,roles,status,followup_at)
        values(key,p_owner,p->>'name',p->'profile',array(select jsonb_array_elements_text(p->'roles')),p->>'status',(p->>'followup_at')::date)
        on conflict(id) do update set name=excluded.name,profile=excluded.profile,roles=excluded.roles,status=excluded.status,
          followup_at=excluded.followup_at,revision=c.revision+1,updated_at=now()
        where c.owner_id=p_owner and c.revision=(p->>'revision')::integer
        returning to_jsonb(c)-'owner_id' into receipt;
    else
      select x.status into previous_status from public.hana_relationship_organizations x where x.owner_id=p_owner and x.id=key;
      insert into public.hana_relationship_organizations as c(id,owner_id,name,profile,status)
        values(key,p_owner,p->>'name',p->'profile',p->>'status')
        on conflict(id) do update set name=excluded.name,profile=excluded.profile,status=excluded.status,
          revision=c.revision+1,updated_at=now()
        where c.owner_id=p_owner and c.revision=(p->>'revision')::integer
        returning to_jsonb(c)-'owner_id' into receipt;
    end if;
    if receipt is null then raise exception 'ri_conflict'; end if;
    if previous_status is distinct from (p->>'status') then
      if previous_status is not null and coalesce(length(p->>'reason'),0)<2 then raise exception 'ri_reason_required'; end if;
      if p->>'evidence_id' is not null and not exists(
        select 1 from public.hana_relationship_intakes i where i.owner_id=p_owner and i.id=(p->>'evidence_id')::uuid
          and (i.contact_id=key or i.organization_id=key)
      ) then raise exception 'ri_reference_conflict'; end if;
      insert into public.hana_relationship_audit(owner_id,subject_id,event,details)
        values(p_owner,key,'status_changed',jsonb_build_object('from',previous_status,'to',p->>'status','reason',p->>'reason','evidence_id',p->>'evidence_id'));
    else
      insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,key,'profile_updated');
    end if;
    return receipt;
  elsif p_action='entity_history' then
    return (select coalesce(jsonb_agg(to_jsonb(x)-'owner_id'),'[]') from public.hana_relationship_audit x where owner_id=p_owner and subject_id=key);
  elsif p_action in ('affiliation','unlink') then
    if p_action='affiliation' then
      insert into public.hana_relationship_affiliations(owner_id,contact_id,organization_id,title)
        values(p_owner,contact,company,p->>'title')
        on conflict(owner_id,contact_id,organization_id) do update set title=excluded.title;
    else
      delete from public.hana_relationship_affiliations where owner_id=p_owner and contact_id=contact and organization_id=company;
    end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,contact,p_action);
    return jsonb_build_object('status','saved');
  elsif p_action='delete_entity' then
    -- The intake FK prevents deletion while it would destroy a source relationship.
    if p->>'kind'='contact' then
      delete from public.hana_relationship_contacts where owner_id=p_owner and id=key;
    else
      delete from public.hana_relationship_organizations where owner_id=p_owner and id=key;
    end if;
    if not found then raise exception 'ri_not_found'; end if;
    delete from public.hana_relationship_audit where owner_id=p_owner and subject_id=key;
    return jsonb_build_object('status','deleted');
  elsif p_action='merge' then
    if key=contact or key=company then raise exception 'ri_conflict'; end if;
    if p->>'kind'='contact' then
      if (select count(*) from public.hana_relationship_contacts where owner_id=p_owner and id in (key,contact))<>2 then raise exception 'ri_not_found'; end if;
      update public.hana_relationship_intakes set contact_id=contact,updated_at=now() where owner_id=p_owner and contact_id=key;
      insert into public.hana_relationship_affiliations(owner_id,contact_id,organization_id,title)
        select owner_id,contact,organization_id,title from public.hana_relationship_affiliations where owner_id=p_owner and contact_id=key
        on conflict do nothing;
      update public.hana_relationship_contacts c set roles=array(select distinct unnest(c.roles||a.roles)),revision=c.revision+1,updated_at=now()
        from public.hana_relationship_contacts a where c.owner_id=p_owner and c.id=contact and a.owner_id=p_owner and a.id=key;
      delete from public.hana_relationship_affiliations where owner_id=p_owner and contact_id=key;
      update public.hana_relationship_contacts set status='封存',revision=revision+1,updated_at=now() where owner_id=p_owner and id=key;
    else
      if (select count(*) from public.hana_relationship_organizations where owner_id=p_owner and id in (key,company))<>2 then raise exception 'ri_not_found'; end if;
      update public.hana_relationship_intakes set organization_id=company,updated_at=now() where owner_id=p_owner and organization_id=key;
      insert into public.hana_relationship_affiliations(owner_id,contact_id,organization_id,title)
        select owner_id,contact_id,company,title from public.hana_relationship_affiliations where owner_id=p_owner and organization_id=key
        on conflict do nothing;
      delete from public.hana_relationship_affiliations where owner_id=p_owner and organization_id=key;
      update public.hana_relationship_organizations set status='封存',revision=revision+1,updated_at=now() where owner_id=p_owner and id=key;
    end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event,details)
      values(p_owner,coalesce(contact,company),'merged',jsonb_build_object('source_id',key,'reason',p->>'reason')),
        (p_owner,key,'archived_by_merge',jsonb_build_object('destination_id',coalesce(contact,company),'reason',p->>'reason'));
    return jsonb_build_object('status','merged');
  elsif p_action='save' then
    insert into public.hana_relationship_intakes(id,owner_id,title,kind,occurred_on,source_text,minutes,expected_attachments,retain_until,public_source)
      values(key,p_owner,p->>'title',p->>'kind',(p->>'occurred_on')::date,p->>'text',(p->>'minutes')::integer,
        (p->>'expected_attachments')::integer,(p->>'retain_until')::date,p->'public_source')
      on conflict(id) do nothing;
    select * into source from public.hana_relationship_intakes where owner_id=p_owner and id=key;
    if not found or source.state='deleting' then raise exception 'ri_conflict'; end if;
    if (source.title,source.kind,source.occurred_on,source.source_text,source.minutes,source.expected_attachments,source.retain_until)
         is distinct from (p->>'title',p->>'kind',(p->>'occurred_on')::date,p->>'text',(p->>'minutes')::integer,
        (p->>'expected_attachments')::integer,(p->>'retain_until')::date) then raise exception 'ri_conflict'; end if;
    return to_jsonb(source)-'owner_id'-'source_text'-'public_source';
  elsif p_action='retention' then
    update public.hana_relationship_intakes set retain_until=(p->>'retain_until')::date,updated_at=now()
      where owner_id=p_owner and id=key and hana_relationship_intakes.state<>'deleting';
    if not found then raise exception 'ri_not_found'; end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,key,'retention_updated');
    return jsonb_build_object('status','saved');
  end if;

  select * into source from public.hana_relationship_intakes where owner_id=p_owner and id=coalesce(parent,key);
  if not found then
    if p_action='delete_finish' then return jsonb_build_object('status','deleted'); end if;
    raise exception 'ri_not_found';
  end if;

  if p_action='delete_begin' then
    if exists(select 1 from public.hana_relationship_jobs where owner_id=p_owner and intake_id=source.id and hana_relationship_jobs.state='processing' and lease_until>now())
       or exists(select 1 from public.hana_relationship_attachments where owner_id=p_owner and intake_id=source.id and upload_token is not null and lease_until>now()) then raise exception 'ri_busy'; end if;
    update public.hana_relationship_intakes set state='deleting',updated_at=now() where owner_id=p_owner and id=source.id;
    return (select coalesce(jsonb_agg(object_path),'[]') from public.hana_relationship_attachments where owner_id=p_owner and intake_id=source.id);
  elsif p_action='delete_finish' and source.state='deleting' then
    delete from public.hana_relationship_audit where owner_id=p_owner and subject_id=source.id;
    delete from public.hana_relationship_intakes where owner_id=p_owner and id=source.id;
    return jsonb_build_object('status','deleted');
  end if;
  if source.state='deleting' then raise exception 'ri_delete_pending'; end if;
  expired:=coalesce(source.retain_until<(now() at time zone 'Asia/Taipei')::date,false);
  if expired and p_action<>'detail' then raise exception 'ri_retention_expired'; end if;

  if p_action='detail' then
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,source.id,'intake_viewed');
    if expired then return jsonb_build_object(
      'intake',to_jsonb(source)-'owner_id'-'source_text'-'public_source','retention_expired',true,
      'attachments','[]'::jsonb,'jobs','[]'::jsonb,'reviews','[]'::jsonb,'assessments','[]'::jsonb);
    end if;
    return jsonb_build_object(
      'intake',to_jsonb(source)-'owner_id',
      'attachments',(select coalesce(jsonb_agg(to_jsonb(a)-'owner_id'-'upload_token'-'object_path'-'file_hash'-'lease_until'),'[]') from public.hana_relationship_attachments a where owner_id=p_owner and intake_id=source.id),
      'jobs',(select coalesce(jsonb_agg(to_jsonb(j)-'owner_id'-'attempt_token'-'consent' order by created_at desc),'[]') from public.hana_relationship_jobs j where owner_id=p_owner and intake_id=source.id),
      'reviews',(select coalesce(jsonb_agg(to_jsonb(r)-'owner_id' order by created_at desc),'[]') from public.hana_relationship_reviews r where owner_id=p_owner and intake_id=source.id),
      'assessments',(select coalesce(jsonb_agg(to_jsonb(a)-'owner_id' order by created_at desc),'[]') from public.hana_relationship_assessments a where owner_id=p_owner and intake_id=source.id));
  elsif p_action='attach_claim' then
    select * into attachment from public.hana_relationship_attachments a where owner_id=p_owner and intake_id=source.id and a.id=key;
    if found and attachment.file_hash<>(p->>'file_hash') then raise exception 'ri_conflict'; end if;
    if attachment.stored_at is not null then return jsonb_build_object('status','stored'); end if;
    if source.state<>'awaiting_confirmation' then raise exception 'ri_conflict'; end if;
    if attachment.upload_token is not null and attachment.lease_until>now() then raise exception 'ri_busy'; end if;
    if attachment.id is null and (select count(*) from public.hana_relationship_attachments where owner_id=p_owner and intake_id=source.id)>=source.expected_attachments then raise exception 'ri_conflict'; end if;
    token:=gen_random_uuid();
    insert into public.hana_relationship_attachments as a(id,owner_id,intake_id,filename,media_type,bytes,file_hash,object_path,upload_token,lease_until)
      values(key,p_owner,source.id,p->>'filename',p->>'media_type',(p->>'bytes')::integer,p->>'file_hash',
        p_owner::text||'/'||source.id::text||'/'||key::text,token,now()+interval '90 seconds')
      on conflict(id) do update set upload_token=token,lease_until=excluded.lease_until
      where a.owner_id=p_owner and a.intake_id=source.id returning object_path into object_key;
    if object_key is null then raise exception 'ri_conflict'; end if;
    return jsonb_build_object('status','claimed','path',object_key,'token',token);
  elsif p_action='attach_finish' then
    update public.hana_relationship_attachments set upload_token=null,lease_until=null,stored_at=case when (p->>'stored')::boolean then now() end
      where id=key and owner_id=p_owner and intake_id=source.id and upload_token=(p->>'token')::uuid;
    if not found then raise exception 'ri_conflict'; end if;
    return jsonb_build_object('status',case when (p->>'stored')::boolean then 'stored' else 'failed' end);
  elsif p_action='attachment' then
    select * into attachment from public.hana_relationship_attachments where id=key and owner_id=p_owner and intake_id=source.id and stored_at is not null;
    if not found then raise exception 'ri_not_found'; end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,source.id,'attachment_link_requested');
    return jsonb_build_object('path',attachment.object_path,'filename',attachment.filename);
  elsif p_action='confirm' then
    if source.state='confirmed' and (source.contact_id,source.organization_id) is not distinct from (contact,company) then
      return jsonb_build_object('status','confirmed');
    end if;
    if source.state<>'awaiting_confirmation' or (contact is null and company is null) or
      source.expected_attachments<>(select count(*) from public.hana_relationship_attachments where owner_id=p_owner and intake_id=source.id and stored_at is not null)
    then raise exception 'ri_confirmation_required'; end if;
    update public.hana_relationship_intakes set contact_id=contact,organization_id=company,state='confirmed',confirmation_at=now(),updated_at=now()
      where owner_id=p_owner and id=source.id;
    update public.hana_relationship_jobs set state='completed' where owner_id=p_owner and intake_id=source.id and hana_relationship_jobs.state='awaiting_confirmation';
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,source.id,'attribution_confirmed');
    return jsonb_build_object('status','confirmed');
  elsif p_action='claim' then
    update public.hana_relationship_jobs set state='failed',error_code='ri_job_expired',finished_at=now(),attempt_token=null
      where owner_id=p_owner and intake_id=source.id and hana_relationship_jobs.state='processing' and lease_until<=now();
    select * into job from public.hana_relationship_jobs where owner_id=p_owner and id=key and intake_id=source.id;
    if job.id is not null and job.purpose<>p->>'purpose' then raise exception 'ri_conflict'; end if;
    if job.id is not null and (job.state<>'failed' or not coalesce((p->>'retry')::boolean,false)) then
      return jsonb_build_object('status',job.state,'id',job.id,'error_code',job.error_code);
    end if;
    if exists(select 1 from public.hana_relationship_jobs where owner_id=p_owner and intake_id=source.id and hana_relationship_jobs.state in ('queued','processing')) then
      raise exception 'ri_busy';
    end if;
    if (select count(*) from public.hana_relationship_jobs where owner_id=p_owner and (created_at>now()-interval '1 hour' or
      finished_at>now()-interval '1 hour'))>=25 then raise exception 'ri_rate_limited'; end if;
    if source.expected_attachments<>(select count(*) from public.hana_relationship_attachments where owner_id=p_owner and intake_id=source.id and stored_at is not null) then
      raise exception 'ri_source_incomplete';
    end if;
    if p->>'purpose'<>'identify' then
      if source.state<>'confirmed' then raise exception 'ri_confirmation_required'; end if;
      select * into strategy from public.hana_relationship_strategies where owner_id=p_owner order by approved_at desc,id limit 1;
      if not found then raise exception 'ri_strategy_required'; end if;
    end if;
    token:=gen_random_uuid();
    insert into public.hana_relationship_jobs as j(id,owner_id,intake_id,purpose,state,model,rules_version,strategy_id,
      attempt_token,lease_until,attempts,consent)
      values(key,p_owner,source.id,p->>'purpose','processing',p->>'model',p->>'rules_version',strategy.id,
        token,now()+interval '130 seconds',1,p->'consent')
      on conflict (id) do update set state='processing', model=excluded.model,rules_version=excluded.rules_version,
        strategy_id=excluded.strategy_id,attempt_token=token,lease_until=excluded.lease_until,attempts=j.attempts+1,
        consent=excluded.consent,error_code=null,finished_at=null
      where j.owner_id=p_owner and j.intake_id=source.id and j.attempts<5 returning id into key;
    if key is null then raise exception 'ri_conflict'; end if;
    return jsonb_build_object('status','claimed','id',key,'token',token,'source',to_jsonb(source)-'owner_id',
      'strategy',case when strategy.id is null then null else to_jsonb(strategy)-'owner_id' end,
      'attachments',(select coalesce(jsonb_agg(to_jsonb(a)-'owner_id'-'upload_token'-'lease_until'),'[]') from public.hana_relationship_attachments a where owner_id=p_owner and intake_id=source.id and stored_at is not null),
      'context',jsonb_build_object(
        'contact',(select name from public.hana_relationship_contacts where owner_id=p_owner and id=source.contact_id),
        'organization',(select name from public.hana_relationship_organizations where owner_id=p_owner and id=source.organization_id),
        'facts',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from (
          select id,note,created_at from public.hana_relationship_reviews where owner_id=p_owner and intake_id=source.id and decision='確認事實'
          order by created_at desc limit 10
        ) r),
        'commitments',(select coalesce(jsonb_agg(to_jsonb(c)),'[]') from (
          select title,status,acceptance,due_on,promised_on from public.hana_relationship_commitments where owner_id=p_owner and intake_id=source.id order by created_at desc limit 8
        ) c)
      ),
      'history',(select coalesce(jsonb_agg(to_jsonb(h)-'owner_id'),'[]') from (
        select a.id,a.purpose,a.created_at,a.report->'confirmed_facts' as confirmed_facts,
          a.report->'unverified_items' as unverified_items,a.report->'next_step' as next_step
        from public.hana_relationship_assessments a join public.hana_relationship_intakes i on i.id=a.intake_id and i.owner_id=a.owner_id
        where a.owner_id=p_owner and i.state='confirmed' and
          (i.id=source.id or (source.contact_id is not null and i.contact_id=source.contact_id)
            or (source.contact_id is null and i.organization_id=source.organization_id))
        order by a.created_at desc limit 3
      ) h));
  elsif p_action='cancel' then
    update public.hana_relationship_jobs set state='cancelled',attempt_token=null,finished_at=now(),error_code=null
      where id=key and owner_id=p_owner and intake_id=source.id and hana_relationship_jobs.state in ('queued','failed','processing','awaiting_confirmation');
    if not found then raise exception 'ri_conflict'; end if;
    return jsonb_build_object('status','cancelled');
  elsif p_action='finish' then
    update public.hana_relationship_jobs j set state=p->>'status',attempt_token=null,lease_until=null,
      result=case when j.purpose='identify' then p->'result' end,error_code=p->>'error_code',finished_at=now()
      where j.id=key and j.owner_id=p_owner and j.intake_id=source.id and j.state='processing' and j.attempt_token=(p->>'token')::uuid and j.lease_until>now()
      returning * into job;
    if not found then raise exception 'ri_conflict'; end if;
    if job.state='completed' and job.purpose<>'identify' then
      insert into public.hana_relationship_assessments(id,owner_id,intake_id,strategy_id,purpose,report)
        values(key,p_owner,source.id,job.strategy_id,job.purpose,p->'result');
    end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,source.id,'analysis_'||job.state);
    return jsonb_build_object('status',job.state,'id',job.id,'error_code',job.error_code);
  elsif p_action='review' then
    if not exists(select 1 from public.hana_relationship_assessments a where a.owner_id=p_owner and a.intake_id=source.id and a.id=(p->>'assessment_id')::uuid) then
      raise exception 'ri_not_found';
    end if;
    insert into public.hana_relationship_reviews(id,owner_id,intake_id,assessment_id,decision,note)
      values(key,p_owner,source.id,(p->>'assessment_id')::uuid,p->>'decision',p->>'note') on conflict(id) do nothing;
    select to_jsonb(r)-'owner_id' into receipt from public.hana_relationship_reviews r where r.owner_id=p_owner and r.id=key
      and r.intake_id=source.id and r.assessment_id=(p->>'assessment_id')::uuid and r.decision=p->>'decision' and r.note=p->>'note';
    if receipt is null then raise exception 'ri_conflict'; end if;
    return receipt;
  elsif p_action='commitment' then
    if source.state<>'confirmed' then raise exception 'ri_confirmation_required'; end if;
    insert into public.hana_relationship_commitments as c(id,owner_id,intake_id,provided_by,title,promised_on,due_on,acceptance,
      completion_evidence,next_action,kind,status)
      values(key,p_owner,source.id,p->>'provided_by',p->>'title',(p->>'promised_on')::date,
        (p->>'due_on')::date,p->>'acceptance',p->>'completion_evidence',p->>'next_action',p->>'kind',p->>'status')
      on conflict (id) do update set provided_by=excluded.provided_by,title=excluded.title,promised_on=excluded.promised_on,
        due_on=excluded.due_on,acceptance=excluded.acceptance,completion_evidence=excluded.completion_evidence,
        next_action=excluded.next_action,kind=excluded.kind,status=excluded.status,revision=c.revision+1,updated_at=now()
      where c.owner_id=p_owner and c.intake_id=source.id and c.revision=(p->>'revision')::integer
      returning to_jsonb(c)-'owner_id' into receipt;
    if receipt is null then raise exception 'ri_conflict'; end if;
    insert into public.hana_relationship_audit(owner_id,subject_id,event) values(p_owner,source.id,'commitment_saved');
    return receipt;
  elsif p_action='handoff' then
    if source.state<>'confirmed' then raise exception 'ri_confirmation_required'; end if;
    select to_jsonb(h)-'owner_id' into receipt from public.hana_relationship_handoffs h where h.owner_id=p_owner and h.id=key and h.intake_id=source.id;
    if found then return receipt; end if;
    select * into project from public.hana_projects where owner_id=p_owner and workspace='work' and id=(p->>'project_id')::uuid;
    if not found or project.active_version_id is null then raise exception 'ri_project_required'; end if;
    if p->>'center'='sales' and p->>'domain' is not null then
      select id into ref_opportunity from public.hana_business_opportunities
        where owner_id=p_owner and canonical_domain=p->>'domain' and branch_key='';
    end if;
    perform public.hana_focus_import(p_owner,project.id,project.active_version_id,
      jsonb_build_array(jsonb_build_object('external_id','relationship:'||key::text,'title',p->>'title','brief',p->>'summary',
        'work_state','todo','priority',2,'assigned_role','HANA','due_at',p->>'due_at')),'manual',key,null);
    select task_id into ref_task from public.hana_external_ids where owner_id=p_owner and provider='manual' and external_id='relationship:'||key::text;
    if ref_task is null then raise exception 'ri_task_conflict'; end if;
    if p->>'center'='sales' and p->>'domain' is not null and ref_opportunity is null then
      insert into public.hana_business_opportunities(owner_id,company_name,website,canonical_domain,stage,fit_reason,linked_task_id,next_followup_at)
        values(p_owner,p->>'company_name',p->>'website',p->>'domain','identified',p->>'summary',ref_task,(p->>'due_at')::timestamptz)
        on conflict(owner_id,canonical_domain,branch_key) do nothing returning id into ref_opportunity;
      if ref_opportunity is null then
        select id into ref_opportunity from public.hana_business_opportunities where owner_id=p_owner and canonical_domain=p->>'domain' and branch_key='';
      end if;
    end if;
    insert into public.hana_relationship_handoffs as h(id,owner_id,intake_id,task_id,opportunity_id,center)
      values(key,p_owner,source.id,ref_task,ref_opportunity,p->>'center') returning to_jsonb(h)-'owner_id' into receipt;
    insert into public.hana_automation_events(owner_id,project,task_id,code,details)
      values(p_owner,project.legacy_name,ref_task,'relationship_handoff',jsonb_build_object('center',p->>'center','external_writes',false));
    return receipt;
  end if;
  raise exception 'ri_invalid_input';
exception when foreign_key_violation then
  raise exception 'ri_reference_conflict';
end $$;

revoke all on function public.hana_relationship(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.hana_relationship(uuid,text,jsonb) to service_role;

commit;
