begin;
create schema civic_private;
revoke all on schema civic_private from public, anon, authenticated, service_role;

-- All callable functions derive authority from the active server-selected subject.
create function civic_private.subject(subject_id uuid)
returns public.demo_identities language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities;
begin
  select * into a from demo_identities where id=subject_id and active for share;
  if not found then raise exception 'UNAUTHENTICATED'; end if;
  return a;
end $$;

create index complaints_ticket on public.complaints(ticket_id);
create index ticket_proofs on public.proofs(ticket_id);
create index ticket_reopens on public.reopen_requests(ticket_id);
create function civic_private.visible(a public.demo_identities, t public.tickets)
returns boolean language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select case a.role
    when 'citizen' then exists(select 1 from hazards h join reports r on r.id=h.original_report_id
                               where h.id=t.hazard_id and r.citizen_id=a.id)
    when 'staff' then t.department_id=a.department_id
    when 'supervisor' then t.escalated or exists(select 1 from complaints where ticket_id=t.id)
    else a.role in ('verifier','admin') end
$$;

create function public.civic_tickets(subject_id uuid, target uuid default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id); item jsonb;
begin
  if target is null then
    return (select coalesce(jsonb_agg(q order by q.created_at desc,q.id),'[]') from
      (select t.* from tickets t where civic_private.visible(a,t)
       order by t.created_at desc,t.id limit 100) q);
  end if;
  select jsonb_build_object(
    'ticket',to_jsonb(t), 'report',to_jsonb(r)-'location'-'request_id',
    'events',coalesce((select jsonb_agg(e order by e.created_at,e.id) from ticket_events e where e.ticket_id=t.id),'[]'),
    'proofs',coalesce((select jsonb_agg(p order by p.created_at,p.id) from proofs p where p.ticket_id=t.id),'[]'),
    'escalations',coalesce((select jsonb_agg(s order by s.created_at,s.id) from escalations s where s.ticket_id=t.id),'[]'),
    'complaints',coalesce((select jsonb_agg(to_jsonb(c)-'request_id' order by c.created_at,c.id) from complaints c where c.ticket_id=t.id),'[]'),
    'reopen_requests',coalesce((select jsonb_agg(to_jsonb(o)-'request_id' order by o.created_at,o.id) from reopen_requests o where o.ticket_id=t.id),'[]')
  ) into item from tickets t join hazards h on h.id=t.hazard_id join reports r on r.id=h.original_report_id
  where t.id=target and civic_private.visible(a,t);
  if not found then raise exception 'NOT_FOUND'; end if;
  return item;
end $$;

-- Reserve the server-generated object name before uploading. Only the Storage API
-- writes objects. A matching private object must exist when evidence is linked.
alter table public.media add column retiring boolean not null default false;
create function public.civic_reserve(subject_id uuid, media_id uuid, usage_type text,
                                   target uuid, mime text, bytes_count integer)
returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id); t tickets; object_name text;
begin
  if usage_type='proof' and a.role='staff' then
    select * into t from tickets where id=target and department_id=a.department_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    if t.status<>'in_progress' then raise exception 'CONFLICT'; end if;
  elsif usage_type is distinct from 'report' or a.role<>'citizen' or target is not null then
    raise exception 'FORBIDDEN';
  end if;
  object_name := a.id::text || '/' || media_id::text || case mime
      when 'image/jpeg' then '.jpg' when 'image/webp' then '.webp' when 'image/png' then '.png' end;
  insert into media(id,uploader_id,purpose,object_key,mime_type,size_bytes,ticket_id)
    values(media_id,a.id,usage_type,object_name,mime,bytes_count,target);
  return object_name;
end $$;

create function civic_private.present(m public.media) returns boolean
language sql stable set search_path = pg_catalog, pg_temp as $$
  select not m.retiring and exists(
    select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
    where o.bucket_id='civicshield-media' and not b.public and o.name=m.object_key
      and o.metadata->>'mimetype'=m.mime_type and o.metadata->>'size'=m.size_bytes::text)
$$;

create function civic_private.evidence(media_id uuid, owner_id uuid, purpose_name text, target uuid)
returns void language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare m media;
begin
  select * into m from media where id=media_id and uploader_id=owner_id and purpose=purpose_name
    and ticket_id is not distinct from target and not retiring for update;
  if not found or not civic_private.present(m) then raise exception 'NOT_FOUND'; end if;
end $$;

create function public.civic_media_key(subject_id uuid, media_id uuid)
returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id); m media;
begin
  select * into m from media where id=media_id and not retiring for share;
  if not found or not civic_private.present(m) then raise exception 'NOT_FOUND'; end if;
  if m.purpose='report' and exists (
    select 1 from reports r left join hazards h on h.original_report_id=r.id left join tickets t on t.hazard_id=h.id
    where r.photo_id=m.id and r.citizen_id=m.uploader_id and
      (a.role='verifier' or (a.role='citizen' and a.id=r.citizen_id)
       or (t.id is not null and civic_private.visible(a,t)))
  ) then return m.object_key; end if;
  if m.purpose='proof' and exists (
    select 1 from proofs p join tickets t on t.id=p.ticket_id
    where p.media_id=m.id and p.uploader_id=m.uploader_id and t.id=m.ticket_id and civic_private.visible(a,t)
  ) then return m.object_key; end if;
  raise exception 'NOT_FOUND';
end $$;

-- Claim before removing anything remotely. A failed Storage removal is retried
-- on subsequent uploads. A concurrent linker takes the same row lock.
create function public.civic_retire(subject_id uuid, failed_id uuid default null)
returns table(id uuid, object_key text) language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare m media;
begin
  perform civic_private.subject(subject_id);
  for m in select x.* from media x where x.uploader_id=subject_id
    and (x.id=failed_id or x.retiring or x.created_at < now()-interval '24 hours')
    and not exists(select 1 from reports r where r.photo_id=x.id)
    and not exists(select 1 from proofs p where p.media_id=x.id)
    order by (x.id=failed_id) desc nulls last,x.created_at limit 10 for update skip locked
  loop
    if not exists(select 1 from reports where photo_id=m.id)
       and not exists(select 1 from proofs where media_id=m.id) then
      update media x set retiring=true where x.id=m.id;
      id:=m.id; object_key:=m.object_key; return next;
    end if;
  end loop;
end $$;

-- Limit only by server-controlled dimensions. Never persist a secret or derive
-- authority from client-supplied forwarding headers.
create table civic_private.login_windows (
  bucket text primary key, started timestamptz not null, attempts integer not null
);
create function public.civic_login_allowed(login_handle text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare k text; n integer; ts timestamptz:=clock_timestamp();
begin
  foreach k in array array['all',coalesce((select 'handle:'||id::text from demo_identities where handle=login_handle),'unknown')] loop
    insert into civic_private.login_windows as w values(k,ts,1)
    on conflict(bucket) do update set
      attempts=case when w.started<=ts-interval '1 minute' then 1 else w.attempts+1 end,
      started=case when w.started<=ts-interval '1 minute' then ts else w.started end
    returning attempts into n;
    if n>(case when k='all' then 90 else 12 end) then return false; end if;
  end loop;
  return true;
end $$;

revoke all on function public.civic_tickets(uuid,uuid), public.civic_media_key(uuid,uuid),
 public.civic_reserve(uuid,uuid,text,uuid,text,integer), public.civic_retire(uuid,uuid),
 public.civic_login_allowed(text) from public,anon,authenticated;
grant execute on function public.civic_tickets(uuid,uuid), public.civic_media_key(uuid,uuid),
 public.civic_reserve(uuid,uuid,text,uuid,text,integer), public.civic_retire(uuid,uuid),
 public.civic_login_allowed(text) to service_role;
commit;
