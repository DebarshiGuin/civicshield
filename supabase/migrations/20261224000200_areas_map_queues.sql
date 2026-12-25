begin;
-- Viewports are display hints only. No territory is enabled by this migration.
create table civic_private.areas(
 city public.city primary key, label text not null, lat float8 not null, lng float8 not null,
 viewport float8[] not null check(cardinality(viewport)=4),
 boundary extensions.geometry(MultiPolygon,4326), provenance text, approved_by text, approved_at timestamptz,
 enabled boolean not null default false,
 check(boundary is null or (extensions.st_isvalid(boundary) and not extensions.st_isempty(boundary))),
 check(not enabled or (boundary is not null and coalesce(length(trim(provenance)),0)>0
   and coalesce(length(trim(approved_by)),0)>0 and approved_at is not null))
);
insert into civic_private.areas(city,label,lat,lng,viewport) values
 ('durgapur','Durgapur',23.52,87.31,array[87.16,23.40,87.46,23.64]),
 ('bardhaman','Bardhaman (Burdwan)',23.23,87.86,array[87.71,23.11,88.01,23.35]);
create table civic_private.wards(
 city public.city references civic_private.areas, ward text check(length(ward) between 1 and 40 and ward<>'unmapped'),
 boundary extensions.geometry(MultiPolygon,4326) not null check(extensions.st_isvalid(boundary)),
 provenance text not null check(length(trim(provenance))>0), primary key(city,ward)
);
create index ward_bounds on civic_private.wards using gist(boundary);

alter table public.hazards add column published_at timestamptz,
 add column public_point extensions.geometry(Point,4326),
 add constraint publication_pair check((published_at is null)=(public_point is null));
create index public_map_gist on public.hazards using gist(public_point) where published_at is not null;
create index public_map_page on public.hazards(city,created_at desc,id desc) where published_at is not null;
create index operational_ticket_page on public.tickets(created_at desc,id desc) where not legacy;
create index operational_report_page on public.reports(created_at desc,id desc) where not legacy;
revoke insert,update,delete,truncate on public.hazards,public.reports,public.tickets,public.proofs from service_role;

-- Receipt locking, role checks and transaction boundaries stay in civic_workflow.
create or replace function civic_private.report_action(a public.demo_identities, op text, target uuid, body jsonb)
returns jsonb language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare r reports; t tickets; hid uuid; dept uuid; loc jsonb:=body->'location';
  pin extensions.geometry; mapped text; publish boolean;
begin
  if op='reportCreate' then
    pin:=extensions.st_setsrid(extensions.st_makepoint((loc->>'longitude')::float8,(loc->>'latitude')::float8),4326);
    perform 1 from civic_private.areas z where z.city=(body->>'city')::city and z.enabled
      and extensions.st_covers(z.boundary,pin) for share;
    if not found then raise exception 'OUTSIDE_AREA'; end if;
    -- A point on two ward boundaries is ambiguous and requires manual routing.
    select case when count(*)=1 then min(w.ward) else 'unmapped' end into mapped
      from civic_private.wards w where w.city=(body->>'city')::city and extensions.st_covers(w.boundary,pin);
    perform civic_private.evidence((body->>'photo_id')::uuid,a.id,'report',null);
    insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source,accuracy_m,photo_id)
    values(a.id,(body->>'request_id')::uuid,(body->>'city')::city,mapped,
      (body->>'category')::category,btrim(body->>'description'),(loc->>'latitude')::float8,
      (loc->>'longitude')::float8,loc->>'source',(loc->>'accuracy_m')::float8,(body->>'photo_id')::uuid)
    returning * into r;
    return to_jsonb(r)-'location'-'request_id';
  end if;
  select * into r from reports where id=target and not legacy for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.status<>'pending' or r.citizen_id=a.id then raise exception 'CONFLICT'; end if;
  if jsonb_typeof(body->'publish_public') is distinct from 'boolean' then raise exception 'BAD_REQUEST'; end if;
  publish:=(body->>'publish_public')::boolean;
  if publish and body->>'decision'<>'approve' then raise exception 'BAD_REQUEST'; end if;
  if body->>'decision'='approve' then
    perform civic_private.evidence(r.photo_id,r.citizen_id,'report',null);
    insert into hazards(original_report_id,city,ward,category,location)
      values(r.id,r.city,r.ward,r.category,r.location) returning id into hid;
    if publish then
      -- Only the generalized point participates in public bbox queries.
      update hazards set published_at=clock_timestamp(),
        public_point=extensions.st_snaptogrid(location::extensions.geometry,0.005)
        where id=hid;
    end if;
    insert into tickets(hazard_id) values(hid) returning * into t;
    perform civic_private.event(t.id,a.id,'report_approved',body->>'reason');
    if publish then perform civic_private.event(t.id,a.id,'published','Generalized map location approved'); end if;
    select d.id into dept from routing_rules rr join departments d on d.id=rr.department_id
      where not rr.legacy and r.ward<>'unmapped' and rr.city=r.city and rr.ward=r.ward and rr.category=r.category and d.active for share of rr,d;
    if found then
      t:=civic_private.assign_ticket(t,dept,t.priority);
      perform civic_private.event(t.id,a.id,'assigned','Automatically routed to department '||dept);
    end if;
  end if;
  update reports set reviewed_by=a.id, reviewed_at=clock_timestamp(), review_reason=btrim(body->>'reason'),
    status=case when body->>'decision'='approve' then 'approved'::report_status else 'rejected'::report_status end
    where id=r.id returning * into r;
  return jsonb_build_object('report',to_jsonb(r)-'location'-'request_id',
                            'ticket',case when t.id is not null then to_jsonb(t) end);
end $$;

create function public.civic_areas() returns jsonb language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('slug',city,'label',label,
   'center',jsonb_build_object('latitude',lat,'longitude',lng),
   'bounds',case when boundary is null then viewport else array[
    extensions.st_xmin(boundary::extensions.box3d),extensions.st_ymin(boundary::extensions.box3d),
    extensions.st_xmax(boundary::extensions.box3d),extensions.st_ymax(boundary::extensions.box3d)] end,
   'reporting_enabled',enabled) order by city),'[]') from civic_private.areas
$$;

create function public.civic_map(area public.city, bbox float8[], kind public.category,
 state_filter public.ticket_status, before_time timestamptz, before_id uuid, page_size integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare result jsonb;
begin
 if page_size is null or page_size not between 1 and 100 or cardinality(bbox)<>4
    or not (bbox[1]>=-180 and bbox[3]<=180 and bbox[2]>=-90 and bbox[4]<=90
      and bbox[3]-bbox[1]>0 and bbox[3]-bbox[1]<=1 and bbox[4]-bbox[2]>0 and bbox[4]-bbox[2]<=1)
    then raise exception 'BAD_REQUEST'; end if;
 select coalesce(jsonb_agg(q order by q.created_at desc,q.id desc),'[]') into result from (
   select h.id,h.city,h.category,t.status,extensions.st_y(h.public_point) as latitude,
     extensions.st_x(h.public_point) as longitude,h.created_at
   from hazards h join reports r on r.id=h.original_report_id
   join tickets t on t.hazard_id=h.id
   join civic_private.areas z on z.city=h.city and z.enabled
   where h.city=area and h.published_at is not null and not r.legacy and not t.legacy and r.status='approved'
    and extensions.st_intersects(h.public_point,extensions.st_makeenvelope(bbox[1],bbox[2],bbox[3],bbox[4],4326))
    and (kind is null or h.category=kind) and (state_filter is null or t.status=state_filter)
    and (before_time is null or (h.created_at,h.id)<(before_time,before_id))
   order by h.created_at desc,h.id desc limit page_size+1
 ) q;
 return result;
end $$;

create function public.civic_queue(subject_id uuid, resource text, state_filter text,
 before_time timestamptz, before_id uuid, page_size integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare a demo_identities:=civic_private.subject(subject_id); result jsonb;
begin
 if page_size is null or page_size not between 1 and 100 then raise exception 'BAD_REQUEST'; end if;
 if resource='reports' then
   if a.role not in ('verifier','citizen') then raise exception 'FORBIDDEN'; end if;
   select coalesce(jsonb_agg(to_jsonb(q)-'location'-'request_id'-'legacy' order by q.created_at desc,q.id desc),'[]')
   into result from (
     select r.* from reports r where not r.legacy and (a.role='verifier' or r.citizen_id=a.id)
     and (state_filter is null or r.status::text=state_filter)
     and (before_time is null or (r.created_at,r.id)<(before_time,before_id))
     order by r.created_at desc,r.id desc limit page_size+1
   ) q;
 elsif resource='tickets' then
   select coalesce(jsonb_agg(to_jsonb(q)-'legacy' order by q.created_at desc,q.id desc),'[]')
   into result from (
     select t.* from tickets t where not t.legacy and civic_private.visible(a,t)
     and (state_filter is null or t.status::text=state_filter or (state_filter='reopen_pending'
       and exists(select from reopen_requests rr where rr.ticket_id=t.id and rr.status='pending')))
     and (before_time is null or (t.created_at,t.id)<(before_time,before_id))
     order by t.created_at desc,t.id desc limit page_size+1
   ) q;
 else raise exception 'BAD_REQUEST'; end if;
 return result;
end $$;

-- Shared across serverless instances. Keys are per-day HMACs, never raw addresses.
create table civic_private.map_windows(
 bucket timestamptz, client text, hits integer not null, primary key(bucket,client)
);
create function public.civic_map_allow(client_key text)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare tick timestamptz:=date_trunc('minute',clock_timestamp()); n integer;
begin
 if client_key is null or length(client_key)<>64 then raise exception 'BAD_REQUEST'; end if;
 delete from civic_private.map_windows where bucket<tick-interval '2 minutes';
 insert into civic_private.map_windows as w values(tick,client_key,1)
 on conflict(bucket,client) do update set hits=w.hits+1 returning hits into n;
 if n>60 then return false; end if;
 insert into civic_private.map_windows as w values(tick,'global',1)
 on conflict(bucket,client) do update set hits=w.hits+1 returning hits into n;
 return n<=1200;
end $$;
revoke all on civic_private.areas,civic_private.wards,civic_private.map_windows from public,anon,authenticated,service_role;
revoke execute on all functions in schema civic_private from public,anon,authenticated,service_role;
revoke all on function public.civic_areas(),public.civic_map_allow(text),
 public.civic_map(public.city,float8[],public.category,public.ticket_status,timestamptz,uuid,int),
 public.civic_queue(uuid,text,text,timestamptz,uuid,int) from public,anon,authenticated;
grant execute on function public.civic_areas(),public.civic_map_allow(text),
 public.civic_map(public.city,float8[],public.category,public.ticket_status,timestamptz,uuid,int),
 public.civic_queue(uuid,text,text,timestamptz,uuid,int) to service_role;
commit;
