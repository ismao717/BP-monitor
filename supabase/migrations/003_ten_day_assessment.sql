-- Applied to the staging database as bp_monitor_ten_day_assessment.
-- Preserves all original measurements. A complete day has both AM and PM readings.
create or replace function public.bp_assessment_completion() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.mode='assessment' then
    new.target:=20;
    select count(*)>=10 into new.completed
    from (
      select r.measurement_local::date as measurement_day
      from public.readings r where r.session_id=new.id and r.patient_id=new.patient_id
      group by r.measurement_local::date
      having bool_or(extract(hour from r.measurement_local)<12)
         and bool_or(extract(hour from r.measurement_local)>=12)
    ) as complete_days;
  end if;
  return new;
end;
$$;
revoke all on function public.bp_assessment_completion() from public,anon,authenticated;
create trigger bp_assessment_completion_rule before insert or update of completed,target on public.sessions
for each row execute function public.bp_assessment_completion();
update public.sessions set target=20 where mode='assessment';
