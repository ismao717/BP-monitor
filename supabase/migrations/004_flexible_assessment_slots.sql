-- Applied migration: bp_monitor_flexible_assessment_slots
alter table public.readings add column assessment_part text check (assessment_part in ('morning','evening'));
CREATE OR REPLACE FUNCTION public.bp_assessment_completion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.mode='assessment' then
 new.target:=20;
 select count(*)>=10 into new.completed from (
 select r.measurement_local::date from public.readings r
 where r.session_id=new.id and r.patient_id=new.patient_id
 group by r.measurement_local::date
 having bool_or(coalesce(r.assessment_part,case when extract(hour from r.measurement_local)<12 then 'morning' else 'evening' end)='morning')
 and bool_or(coalesce(r.assessment_part,case when extract(hour from r.measurement_local)<12 then 'morning' else 'evening' end)='evening')
 ) as complete_days;
 end if;
 return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_slotted_reading(p_id uuid, p_session uuid, p_s integer, p_d integer, p_pulse integer, p_at timestamp with time zone, p_local timestamp without time zone, p_tz text, p_notes text, p_expected timestamp with time zone, p_part text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; patient uuid; r public.readings; m text;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 select p.id into patient from public.patients p where p.user_id=auth.uid();
 if patient is null then raise exception 'not_patient'; end if;
 select s.mode into m from public.sessions s where s.id=p_session and s.patient_id=patient;
 if m is null then raise exception 'not_session'; end if;
 if p_part is not null and (p_part not in ('morning','evening') or m<>'assessment') then raise exception 'invalid_part'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_session::text,1));
 result:=public.save_reading(p_id,p_session,p_s,p_d,p_pulse,p_at,p_local,p_tz,p_notes,p_expected);
 select * into r from public.readings where id=p_id and patient_id=patient and session_id=p_session;
 if not found then raise exception 'not_allowed'; end if;
 if p_part is not null then
 if r.assessment_part is not null and r.assessment_part<>p_part then raise exception 'slot_conflict'; end if;
 if r.assessment_part is null then
 update public.readings set assessment_part=p_part where id=p_id and patient_id=patient and session_id=p_session returning * into r;
 update public.sessions set completed=completed where id=p_session and patient_id=patient;
 end if;
 end if;
 return to_jsonb(r)||jsonb_build_object('mode',m);
end;
$function$;

revoke all on function public.bp_assessment_completion() from public,anon,authenticated;
revoke all on function public.save_slotted_reading(uuid,uuid,int,int,int,timestamptz,timestamp,text,text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.save_slotted_reading(uuid,uuid,int,int,int,timestamptz,timestamp,text,text,timestamptz,text) to authenticated;
