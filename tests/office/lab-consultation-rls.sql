\set ON_ERROR_STOP on
alter table auth.users add column raw_app_meta_data jsonb not null default '{}';
create or replace function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;
grant usage on schema auth to anon,authenticated;
\i supabase/migrations/20261104180000_intake_receipts.sql
\i supabase/migrations/202612110001_lab_consultation_intake.sql
begin;
update auth.users set raw_app_meta_data='{"hana_office_access":true,"hana_reservation_read_access":true}';
insert into auth.users(id,raw_app_meta_data) values
 ('10000000-0000-4000-8000-000000000002','{"hana_office_access":true,"hana_reservation_read_access":true}');
set local role service_role;
do $$
declare
 source_id uuid:='99999999-0000-4000-8000-000000000001';
 owner_id uuid:='10000000-0000-4000-8000-000000000001';
begin
 if not public.hana_import_lab_consultation(source_id,owner_id,'digest','Synthetic Student','兩者皆有需求',now(),now(),repeat('a',1024)) then
  raise exception 'import failed';
 end if;
 if not public.hana_import_lab_consultation(source_id,owner_id,'digest','Synthetic Student','兩者皆有需求',now(),now(),repeat('a',1024)) then
  raise exception 'idempotent receipt failed';
 end if;
 if public.hana_import_lab_consultation(source_id,owner_id,'other','Synthetic Student','兩者皆有需求',now(),now(),'modified') then
  raise exception 'conflicting receipt accepted';
 end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.hana_consultations) <> 1 then raise exception 'unexpected record count'; end if;
 if (select length(lab_response) from public.hana_consultations) <> 1024 then raise exception 'answers lost'; end if;
 if has_function_privilege('anon','public.hana_import_lab_consultation(uuid,uuid,text,text,text,timestamptz,timestamptz,text)','EXECUTE')
  or has_function_privilege('authenticated','public.hana_import_lab_consultation(uuid,uuid,text,text,text,timestamptz,timestamptz,text)','EXECUTE') then
  raise exception 'public import grant';
 end if;
end $$;
set local role authenticated;
set local request.jwt.claims='{"app_metadata":{"hana_office_access":true,"hana_reservation_read_access":true}}';
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select 1 from public.hana_consultations) then raise exception 'foreign response visible'; end if;
end $$;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
do $$ begin
 if not exists(select 1 from public.hana_consultations) then raise exception 'owner response missing'; end if;
 if has_column_privilege('public.hana_consultations','lab_response','UPDATE') then raise exception 'source answer editable'; end if;
end $$;
rollback;
