begin;
-- Provisioned previously in HANA FOCUS production. This definition also allows
-- a fresh test database to reach the same schema through checked-in migrations.
create table if not exists public.hana_consultations (
 id uuid primary key references public.hana_intake_receipts(id),
 owner_id uuid not null references auth.users(id),
 student_name text not null check (length(student_name) between 1 and 50),
 direction text not null check (direction in ('專業課程與學習規劃','香氛商品開發','兩者皆有需求')),
 submitted_at timestamptz not null, response_summary text not null check (length(response_summary)<=1000),
 status text not null default '問卷已完成' check (status in ('問卷已完成','已預約','諮詢已完成','後續追蹤','已結案','暫緩')),
 appointment_at timestamptz, teacher_notes text not null default '' check (length(teacher_notes)<=10000),
 course_advice text not null default '' check (length(course_advice)<=10000),
 product_advice text not null default '' check (length(product_advice)<=10000),
 next_action text not null default '' check (length(next_action)<=5000),
 follow_up_date date, updated_at timestamptz not null default now()
);
alter table public.hana_consultations enable row level security;
revoke all on public.hana_consultations from anon, authenticated;
grant select, update (appointment_at,course_advice,follow_up_date,next_action,product_advice,status,teacher_notes,updated_at)
 on public.hana_consultations to authenticated;
drop policy if exists consultation_owner_read on public.hana_consultations;
create policy consultation_owner_read on public.hana_consultations for select to authenticated using
 (owner_id=(select auth.uid()) and (select auth.jwt())->'app_metadata'->>'hana_office_access'='true'
 and (select auth.jwt())->'app_metadata'->>'hana_reservation_read_access'='true');
drop policy if exists consultation_owner_edit on public.hana_consultations;
create policy consultation_owner_edit on public.hana_consultations for update to authenticated using
 (owner_id=(select auth.uid()) and (select auth.jwt())->'app_metadata'->>'hana_office_access'='true'
 and (select auth.jwt())->'app_metadata'->>'hana_reservation_read_access'='true')
 with check (owner_id=(select auth.uid()) and (select auth.jwt())->'app_metadata'->>'hana_office_access'='true'
 and (select auth.jwt())->'app_metadata'->>'hana_reservation_read_access'='true');

alter table public.hana_consultations add column lab_response text check (length(lab_response)<=32000);

create function public.hana_import_lab_consultation(
 p_id uuid, p_owner uuid, p_digest text, p_name text, p_direction text,
 p_submitted_at timestamptz, p_appointment_at timestamptz, p_response text
) returns boolean language plpgsql security definer set search_path='' as $$
declare receipt public.hana_intake_receipts;
begin
 if not exists (select 1 from auth.users where id=p_owner
  and raw_app_meta_data->>'hana_office_access'='true'
  and raw_app_meta_data->>'hana_reservation_read_access'='true') then return false; end if;
 insert into public.hana_intake_receipts(id,owner_id,digest,student_name,courses,status,ip_hash,source,created_at)
 values(p_id,p_owner,p_digest,left(p_name,50),'[]'::jsonb,'saved','lab-server','HANA SCENT BUSINESS LAB',p_submitted_at)
 on conflict (id) do nothing;
 select * into receipt from public.hana_intake_receipts where id=p_id;
 if receipt.owner_id is distinct from p_owner or receipt.source is distinct from 'HANA SCENT BUSINESS LAB'
  or receipt.digest is distinct from p_digest then return false; end if;
 insert into public.hana_consultations(id,owner_id,student_name,direction,submitted_at,appointment_at,response_summary,lab_response)
 values(p_id,p_owner,left(p_name,50),p_direction,p_submitted_at,p_appointment_at,left(p_response,1000),p_response)
 on conflict (id) do nothing;
 return true;
end;
$$;
revoke all on function public.hana_import_lab_consultation(uuid,uuid,text,text,text,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.hana_import_lab_consultation(uuid,uuid,text,text,text,timestamptz,timestamptz,text) to service_role;
commit;
