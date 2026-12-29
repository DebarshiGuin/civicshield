-- Run as postgres after applying all migrations. Read-only, even before seed.
begin read only;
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
select 'Deployment structure verified' as result;
commit;
