-- ONE-TIME OWNER ACTION. In https://supabase.com/dashboard/project/ovwvlxslxseecsywmahf/sql/new
-- confirm the project reference matches the active Vercel SUPABASE_URL. SQL cannot
-- attest to those dashboard settings. Confirm Google-only sign-in and the private
-- schema excluded from the Data API. Never run on v0.1 or via app/CI migrations.
-- Run the entire file once, as postgres. Existing AMRUT pilot approvals are required
-- and never replaced. Any exception aborts both activations.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
set local search_path = pg_catalog, pg_temp;
lock table civic_private.areas in share row exclusive mode;
lock table civic_private.wards, public.routing_rules, public.departments,
           public.deadline_rules, public.hazards in share mode;

-- Standalone copy for SQL Editor. CI checks equality with check-deployment.sql.
do $audit$
declare
  tbl text;
  role_name text;
  routine regprocedure;
begin
  if (select array_agg(version::text order by version) from supabase_migrations.schema_migrations)
      is distinct from array['20261221000100','20261221000200','20261221000300','20261221000400','20261224000100','20261224000200','20261224000300','20261225000100','20261226000100','20261226000200','20261228000100'] then
    raise exception 'Unexpected migration history';
  end if;
  if not exists (select from pg_extension where extname='postgis' and extnamespace='extensions'::regnamespace)
     or not exists (select from pg_extension where extname='pg_cron') then
    raise exception 'Extension configuration mismatch';
  end if;

  foreach tbl in array array['demo_identities','departments','routing_rules','deadline_rules',
    'media','reports','hazards','tickets','proofs','ticket_events','escalations','complaints',
    'reopen_requests','operation_receipts','scheduler_runs'] loop
    if not exists (select from pg_class where oid=('public.'||tbl)::regclass and relrowsecurity)
       or exists (select from pg_policies where schemaname='public' and tablename=tbl)
       or not has_table_privilege('service_role','public.'||tbl,'SELECT') then
      raise exception 'Table security mismatch on %',tbl;
    end if;
    if has_table_privilege('service_role','public.'||tbl,'INSERT,UPDATE,TRUNCATE')
       or has_table_privilege('service_role','public.'||tbl,'DELETE') is distinct from (tbl='media') then
      raise exception 'Unexpected direct write grants on %',tbl;
    end if;
    foreach role_name in array array['anon','authenticated'] loop
      if has_table_privilege(role_name,'public.'||tbl,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         or has_any_column_privilege(role_name,'public.'||tbl,'SELECT,INSERT,UPDATE,REFERENCES') then
        raise exception 'Unexpected client grants on %',tbl;
      end if;
    end loop;
  end loop;

  foreach role_name in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(role_name,'civic_private','USAGE,CREATE') or exists (
      select from pg_proc where pronamespace='civic_private'::regnamespace
        and has_function_privilege(role_name,oid,'EXECUTE')
    ) then raise exception 'Unexpected private access for %',role_name; end if;
  end loop;
  if (select count(*) from pg_proc where pronamespace='public'::regnamespace and left(proname,6)='civic_') <> 19
    then raise exception 'Unexpected RPC set'; end if;
  if has_function_privilege('service_role','public.civic_login_allowed(text)','EXECUTE')
    then raise exception 'Legacy login must stay retired'; end if;
  foreach routine in array array[
    'public.civic_tickets(uuid,uuid)'::regprocedure, 'public.civic_media_key(uuid,uuid)'::regprocedure,
    'public.civic_reserve(uuid,uuid,text,uuid,text,integer)'::regprocedure,
    'public.civic_retire(uuid,uuid)'::regprocedure, 'public.civic_finish_retirement(uuid[])'::regprocedure,
    'public.civic_area_allow(text)'::regprocedure,'public.civic_areas()'::regprocedure,'public.civic_map_allow(text)'::regprocedure,
    'public.civic_identity(uuid,uuid)'::regprocedure,'public.civic_catalog(uuid)'::regprocedure,
    'public.civic_map(public.city,float8[],public.category,public.ticket_status,timestamptz,uuid,int)'::regprocedure,
    'public.civic_queue(uuid,text,text,timestamptz,uuid,int)'::regprocedure,
    'public.civic_profile(uuid,jsonb)'::regprocedure,
    'public.civic_publication(uuid,text)'::regprocedure,
    'public.civic_render_allow(text,boolean)'::regprocedure,
    'public.civic_search(uuid,text,text,numeric,uuid,int,jsonb)'::regprocedure,
    'public.civic_workflow(uuid,text,uuid,jsonb)'::regprocedure,
    'public.civic_manage(uuid,text,jsonb)'::regprocedure] loop
    if has_function_privilege('anon',routine,'EXECUTE')
       or has_function_privilege('authenticated',routine,'EXECUTE')
       or not has_function_privilege('service_role',routine,'EXECUTE') then
      raise exception 'RPC grant mismatch on %',routine;
    end if;
  end loop;

  if not exists (select from storage.buckets where id='civicshield-media' and public is false
        and file_size_limit=3145728 and cardinality(allowed_mime_types)=3
        and allowed_mime_types @> array['image/jpeg','image/png','image/webp']::text[])
     or (select count(*) from pg_class where oid in ('storage.objects'::regclass,'storage.buckets'::regclass)
         and relrowsecurity) <> 2
     or exists (select from pg_policies where schemaname='storage' and tablename in ('objects','buckets')) then
    raise exception 'Review Storage privacy, limits or policies before proceeding';
  end if;
  if not exists (select from civic_private.areas where city='bardhaman' and label='Burdwan')
     or not exists (select from civic_private.areas where city='durgapur') then
    raise exception 'Missing service area or incorrect display label';
  end if;
  if (select count(*) from cron.job where jobname='civicshield-deadlines'
       or command like '%civic_private.escalate%') <> 1
     or not exists (select from cron.job where jobname='civicshield-deadlines'
       and active and schedule='*/5 * * * *' and database=current_database()
       and command='select civic_private.escalate(null);') then
    raise exception 'Unexpected deadline job';
  end if;
end $audit$;

do $pilot$
declare
  sample record;
  area civic_private.areas;
  pin extensions.geometry;
  exterior extensions.geometry;
begin
  if not exists (select from cron.job j join cron.job_run_details d using (jobid)
      join public.scheduler_runs r on r.started_at between d.start_time and d.end_time
      where j.jobname='civicshield-deadlines' and d.status='succeeded'
        and r.source='cron' and r.actor_id is null and r.finished_at between r.started_at and d.end_time
        and r.finished_at >= now() - interval '15 minutes') then
    raise exception 'No recent successful scheduled sweep with a matching receipt';
  end if;
  if not exists (select from public.demo_identities where active and role='citizen'
      and civic_private.google_user(auth_user_id)) then
    raise exception 'Expected a confirmed Google-linked citizen';
  end if;
  if (select count(*) from public.deadline_rules where ack_hours between 1 and 720
      and resolve_hours between ack_hours + 1 and 2160) <> 3 then
    raise exception 'Review low, medium and high deadline rules';
  end if;
  if (select count(*) from public.departments where active and not legacy) <> 8
     or (select count(distinct department_id) from public.routing_rules where not legacy) <> 8 then
    raise exception 'Expected eight active pilot departments in use';
  end if;
  if (select count(*) from civic_private.areas) <> 2
     or exists (select from civic_private.areas a join public.hazards h using(city)
                where not a.enabled and h.published_at is not null) then
    raise exception 'Review area count or previously published markers before reactivation';
  end if;

  -- Independent landmarks (OpenStreetMap contributors via Mapcarta), longitude first.
  -- Junction Mall https://mapcarta.com/W249735564 and Curzon Gate https://mapcarta.com/W396968685
  -- Each landmark must be strictly inside its city and outside the other.
  for sample in select * from (values
      ('durgapur'::public.city,43,87.29117,23.53909),
      ('bardhaman'::public.city,35,87.86755,23.24042)
    ) as checks(city,wards,lng,lat)
  loop
    select * into strict area from civic_private.areas where city=sample.city;
    if coalesce(area.provenance,'') !~* 'AMRUT'
       or area.approved_by is null or area.approved_at is null
       or btrim(area.approved_by)='' or area.approved_at > now()
       or area.approved_by ~* 'pending|declined|revoked|rejected|unapproved' then
      raise exception '% requires AMRUT provenance and consistent approval records',sample.city;
    end if;
    if area.boundary is null or extensions.st_srid(area.boundary) <> 4326
       or extensions.st_isempty(area.boundary) or not extensions.st_isvalid(area.boundary)
       or extensions.st_equals(area.boundary,extensions.st_envelope(area.boundary)) then
      raise exception 'Review % municipal polygon',sample.city;
    end if;
    pin := extensions.st_setsrid(extensions.st_makepoint(sample.lng,sample.lat),4326);
    select boundary into strict exterior from civic_private.areas where city<>sample.city;
    if not extensions.st_contains(area.boundary,pin) or extensions.st_covers(exterior,pin)
       or (select count(*) from civic_private.wards w where w.city=sample.city
           and extensions.st_covers(w.boundary,pin)) <> 1 then
      raise exception '% landmark does not resolve to exactly one city and ward',sample.city;
    end if;
    -- Check a representative interior point per ward. Shared edges can still
    -- resolve to unmapped, in which case report_action requires manual routing.
    if (select count(*) from civic_private.wards where city=sample.city) <> sample.wards
       or exists (select from civic_private.wards w where w.city=sample.city
        and (w.provenance !~* 'AMRUT' or btrim(w.ward)='' or extensions.st_srid(w.boundary)<>4326
          or extensions.st_isempty(w.boundary) or not extensions.st_isvalid(w.boundary)
          or not extensions.st_covers(area.boundary,extensions.st_pointonsurface(w.boundary)))) then
      raise exception 'Review % ward count, provenance or geographic coverage',sample.city;
    end if;
    -- Verify every expected key, not just the total. "other" is routed manually.
    if (select count(*) from public.routing_rules where city=sample.city and not legacy) < 15*sample.wards
       or exists (select from civic_private.wards w
        cross join unnest(array['pothole','manhole','drain','wiring','damaged_road','footpath','signal','road_sign','obstruction','facility','garbage','waterlogging','sewage','pole','streetlight']::public.category[]) c(kind)
        where w.city=sample.city and not exists (
          select from public.routing_rules r join public.departments d on r.department_id=d.id
          where r.city=w.city and r.ward=w.ward and r.category=c.kind
            and not r.legacy and d.active and not d.legacy)) then
      raise exception 'Review % pilot route keys and departments',sample.city;
    end if;
  end loop;

  update civic_private.areas
    set enabled=true
    where city in ('durgapur','bardhaman') and not enabled;
  if (select count(*) from jsonb_array_elements(public.civic_areas()) x
      where x->>'reporting_enabled'='true') <> 2 then
    raise exception 'Service area RPC did not confirm both activations';
  end if;
end $pilot$;
select public.civic_areas() as verified_service_areas;
commit;
