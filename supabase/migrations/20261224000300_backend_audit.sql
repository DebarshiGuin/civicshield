begin;

-- Display-only change. Do not infer, enable or replace any coverage.
update civic_private.areas set label='Burdwan' where city='bardhaman';

-- The old unique keys span both archives and operational records, but archived
-- rows cannot be edited or selected in the catalogue. Keep each set unique.
alter table public.departments add constraint departments_name_archive_key unique(name,legacy);
alter table public.routing_rules add constraint routing_rules_archive_key unique(city,ward,category,legacy);
alter table public.departments drop constraint departments_name_key;
alter table public.routing_rules drop constraint routing_rules_city_ward_category_key;

-- Assignments and reopenings already acquire FOR SHARE on the department.
-- Check after obtaining its update lock so concurrent work cannot be stranded.
create function civic_private.guard_department_disable()
returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if exists (select from public.tickets t where t.department_id=new.id
             and not t.legacy and t.status <> 'closed') then
    raise exception 'DEPARTMENT_HAS_WORK';
  end if;
  return new;
end $$;
create trigger guard_department_disable before update of active on public.departments
  for each row when (old.active and not new.active and not old.legacy)
  execute function civic_private.guard_department_disable();

-- Allow an owner to withdraw one publication without disabling a city or
-- editing a report, proof, event or receipt. Keep the reason safe for the timeline.
create function civic_private.withdraw_publication(hazard uuid, note text)
returns boolean language plpgsql set search_path=pg_catalog,pg_temp as $$
declare tid uuid;
begin
  if length(btrim(coalesce(note,''))) not between 3 and 1000 then raise exception 'BAD_REQUEST'; end if;
  select id into tid from public.tickets where hazard_id=hazard and not legacy for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.hazards set published_at=null, public_point=null
    where id=hazard and published_at is not null;
  if not found then return false; end if;
  perform civic_private.event(tid,null,'publication_withdrawn',btrim(note));
  return true;
end $$;
revoke all on function civic_private.guard_department_disable(),
  civic_private.withdraw_publication(uuid,text) from public,anon,authenticated,service_role;

-- Configuration and case writes already go through owner-defined RPCs.
-- Keep only the direct DELETE used to finish cleanup of retired uploads.
revoke insert,update,delete,truncate on public.departments,public.routing_rules,
  public.deadline_rules,public.complaints,public.reopen_requests from service_role;
revoke insert,update,truncate on public.media from service_role;
commit;
