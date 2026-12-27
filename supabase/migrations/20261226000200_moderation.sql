begin;
set local lock_timeout='5s';
-- Inherit only the existing pilot's equivalent ward routes. Ambiguous categories
-- stay unassigned for an audited admin decision.
insert into public.routing_rules(city,ward,category,department_id)
select r.city,r.ward,v.kind::public.category,r.department_id
from public.routing_rules r
join civic_private.wards w using(city,ward)
join public.departments d on d.id=r.department_id and d.active and not d.legacy
join (values ('damaged_road','pothole'),
             ('footpath','pothole'),
             ('road_sign','pothole'),
             ('obstruction','pothole'),
             ('facility','pothole'),
             ('garbage','manhole'),
             ('signal','wiring'),
             ('waterlogging','drain'),
             ('sewage','manhole'),
             ('pole','wiring'),
             ('streetlight','wiring')) v(kind,source)
  on v.source=r.category::text
where not r.legacy on conflict(city,ward,category,legacy) do nothing;

-- Keep identity and application role separate from self-service preferences.
create table civic_private.preferences(
 actor uuid primary key references public.demo_identities,
 city public.city not null, appearance text not null check(appearance in ('system','dark','light'))
);
alter table civic_private.preferences enable row level security;
revoke all on civic_private.preferences from public,anon,authenticated,service_role;
create function public.civic_profile(subject_id uuid, changes jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare a demo_identities; p civic_private.preferences; mail text;
begin
 if changes is not null then
   perform 1 from demo_identities where id=subject_id for update;
 end if;
 a:=civic_private.subject(subject_id);
 select email into mail from auth.users where id=a.auth_user_id and email_confirmed_at is not null;
 if mail is null then raise exception 'UNAUTHENTICATED'; end if;
 if changes is not null then
   if changes-array['name','city','appearance'] <> '{}'::jsonb
     or length(trim(coalesce(changes->>'name',''))) not between 2 and 60
     or changes->>'name' ~ '[[:cntrl:]<>]' then raise exception 'BAD_REQUEST'; end if;
   if a.role<>'citizen' and a.name<>changes->>'name' then raise exception 'FORBIDDEN'; end if;
   update demo_identities set name=trim(changes->>'name') where id=a.id returning * into a;
   insert into civic_private.preferences values(a.id,(changes->>'city')::city,changes->>'appearance')
   on conflict(actor) do update set city=excluded.city,appearance=excluded.appearance;
 end if;
 select * into p from civic_private.preferences where actor=a.id;
 return jsonb_build_object('name',a.name,'email',mail,'role',a.role,
    'configured',p.actor is not null,'city',coalesce(p.city,'durgapur'),'appearance',coalesce(p.appearance,'system'));
end $$;

-- Private recipes are bound to immutable evidence. Only a flattened derivative
-- is delivered. Null means withheld, [] explicitly approves an unmasked copy.
create table civic_private.publications(
 hazard uuid primary key references public.hazards,
 mode text not null check(mode in ('exact','generalised','withheld')),
 summary text not null check(length(trim(summary)) between 3 and 1000),
 masks jsonb check(jsonb_array_length(masks)<=24),
 repair uuid references public.proofs, repair_masks jsonb check(jsonb_array_length(repair_masks)<=24),
 check ((repair is null)=(repair_masks is null))
);
alter table civic_private.publications enable row level security;
revoke all on civic_private.publications from public,anon,authenticated,service_role;
alter table public.hazards add column location_withheld boolean not null default false;
alter table public.hazards drop constraint publication_pair,
 add constraint publication_pair check (
   (published_at is null and public_point is null)
   or (published_at is not null and location_withheld=(public_point is null)));

-- Receipt locking, role checks and transaction boundaries stay in civic_workflow.
create or replace function civic_private.report_action(a public.demo_identities, op text, target uuid, body jsonb)
returns jsonb language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare r reports; t tickets; hid uuid; dept uuid; loc jsonb:=body->'location';
  pin extensions.geometry; mapped text; publish boolean; approved category; pub jsonb:=body->'publication';
begin
  if op='reportCreate' then
    if body->>'category'='other' then raise exception 'BAD_REQUEST'; end if;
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
  if (pub is not null and not publish) or (body?'correction' and
    (body->>'decision'<>'approve' or coalesce(body#>>'{correction,category}','other')='other'
      or length(trim(coalesce(body#>>'{correction,reason}',''))) not between 3 and 1000))
    then raise exception 'BAD_REQUEST'; end if;
  approved:=coalesce((body#>>'{correction,category}')::category,r.category);
  if body->>'decision'='approve' then
    perform civic_private.evidence(r.photo_id,r.citizen_id,'report',null);
    insert into hazards(original_report_id,city,ward,category,location)
      values(r.id,r.city,r.ward,approved,r.location) returning id into hid;
    if publish then
      if pub is not null then
        insert into civic_private.publications(hazard,mode,summary,masks)
          values(hid,pub->>'precision',pub->>'summary',nullif(pub->'photo','null'::jsonb));
      end if;
      update hazards set published_at=clock_timestamp(),
        location_withheld=coalesce(pub->>'precision'='withheld',false),
        public_point=case pub->>'precision'
         when 'exact' then location::extensions.geometry
         when 'withheld' then null
         else extensions.st_snaptogrid(location::extensions.geometry,0.005) end
        where id=hid;
    end if;
    insert into tickets(hazard_id) values(hid) returning * into t;
    perform civic_private.event(t.id,a.id,'report_approved',body->>'reason');
    if approved<>r.category then
      perform civic_private.event(t.id,a.id,'category_corrected',r.category::text||' → '||approved::text||': '||left(body#>>'{correction,reason}',900));
    end if;
    if publish then perform civic_private.event(t.id,a.id,'published',
      coalesce(pub->>'precision','generalised')||' location · '||
      case when jsonb_typeof(pub->'photo')='array' then 'photo reviewed' else 'photo withheld' end); end if;
    select d.id into dept from routing_rules rr join departments d on d.id=rr.department_id
      where not rr.legacy and r.ward<>'unmapped' and rr.city=r.city and rr.ward=r.ward and rr.category=approved and d.active for share of rr,d;
    if found then
      t:=civic_private.assign_ticket(t,dept,t.priority);
      perform civic_private.event(t.id,a.id,'assigned','Automatically routed to department '||dept);
    else
      perform civic_private.event(t.id,a.id,'manual_routing','No matching active ward route');
    end if;
  end if;
  update reports set reviewed_by=a.id, reviewed_at=clock_timestamp(), review_reason=btrim(body->>'reason'),
    status=case when body->>'decision'='approve' then 'approved'::report_status else 'rejected'::report_status end
    where id=r.id returning * into r;
  return jsonb_build_object('report',to_jsonb(r)-'location'-'request_id',
                            'ticket',case when t.id is not null then to_jsonb(t) end);
end $$;

create or replace function civic_private.ticket_action(a public.demo_identities, op text, t public.tickets, body jsonb)
returns jsonb language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare
  kind text; note text:=btrim(coalesce(body->>'reason',body->>'description'));
  rec_id uuid; dept uuid; proof proofs; reopening reopen_requests;
  accepted boolean:=body->>'decision'='approve';
  verdict report_status:=case when accepted then 'approved'::report_status else 'rejected'::report_status end;
begin
  if op='assign' then
    dept:=(body->>'department_id')::uuid;
    if a.role='supervisor' then
      if not t.escalated then raise exception 'NOT_FOUND'; end if;
      if t.status not in ('assigned','acknowledged','in_progress') or t.department_id=dept then
        raise exception 'CONFLICT';
      end if;
    elsif t.status<>'unassigned' then raise exception 'CONFLICT'; end if;
    t:=civic_private.assign_ticket(t,dept,(body->>'priority')::priority);
    kind:='assigned';
    note:='Assigned to department '||dept||'. '||note;
  elsif op='work' then
    if body->>'action'='acknowledge' and t.status='assigned' then
      update tickets set status='acknowledged',acknowledged_at=clock_timestamp() where id=t.id returning * into t;
      kind:='acknowledged';
    elsif body->>'action'='start' and t.status='acknowledged' then
      update tickets set status='in_progress' where id=t.id returning * into t;
      kind:='started';
    elsif body->>'action'='update' and t.status='in_progress' then
      kind:='work_updated';
    else raise exception 'CONFLICT'; end if;
  elsif op='proofSubmit' then
    if t.status<>'in_progress' then raise exception 'CONFLICT'; end if;
    perform civic_private.evidence((body->>'photo_id')::uuid,a.id,'proof',t.id);
    insert into proofs(ticket_id,uploader_id,media_id,description)
      values(t.id,a.id,(body->>'photo_id')::uuid,note);
    update tickets set status='proof_pending' where id=t.id returning * into t;
    kind:='proof_submitted';
  elsif op='proofReview' then
    if t.status<>'proof_pending' then raise exception 'CONFLICT'; end if;
    select * into proof from proofs where ticket_id=t.id and status='pending' for update;
    if not found or proof.id is distinct from (body->>'proof_id')::uuid then raise exception 'CONFLICT'; end if;
    if proof.uploader_id=a.id then raise exception 'FORBIDDEN'; end if;
    if accepted then perform civic_private.evidence(proof.media_id,proof.uploader_id,'proof',t.id); end if;
    update proofs set status=verdict,reviewed_by=a.id,reviewed_at=clock_timestamp(),review_reason=note
      where id=proof.id;
    update tickets set status=case when accepted then 'closed'::ticket_status else 'in_progress'::ticket_status end,
      closed_at=case when accepted then clock_timestamp() end where id=t.id returning * into t;
    if body?'repair_photo' then
      if not accepted then raise exception 'BAD_REQUEST'; end if;
      update civic_private.publications p set repair=proof.id,repair_masks=body->'repair_photo'
        from hazards h where p.hazard=h.id and h.id=t.hazard_id and h.published_at is not null;
      if not found then raise exception 'CONFLICT'; end if;
      perform civic_private.event(t.id,a.id,'repair_published','Repair photograph approved for publication');
    end if;
    kind:=case when accepted then 'proof_accepted' else 'proof_rejected' end;
  elsif op='complaint' then
    insert into complaints(ticket_id,citizen_id,request_id,reason) values(t.id,a.id,(body->>'request_id')::uuid,note)
      returning id into rec_id;
    kind:='complaint_created';
  elsif op='reopen' then
    if t.status<>'closed' then raise exception 'CONFLICT'; end if;
    insert into reopen_requests(ticket_id,citizen_id,request_id,reason)
      values(t.id,a.id,(body->>'request_id')::uuid,note) returning id into rec_id;
    kind:='reopen_requested';
  elsif op='reopenReview' then
    if t.status<>'closed' then raise exception 'CONFLICT'; end if;
    select * into reopening from reopen_requests where ticket_id=t.id and status='pending' for update;
    if not found or reopening.id is distinct from (body->>'reopen_id')::uuid then raise exception 'CONFLICT'; end if;
    if reopening.citizen_id=a.id then raise exception 'FORBIDDEN'; end if;
    update reopen_requests set status=verdict,reviewed_by=a.id,review_reason=note where id=reopening.id;
    if accepted then t:=civic_private.assign_ticket(t,t.department_id,t.priority,true); end if;
    if accepted then
      update civic_private.publications set repair=null,repair_masks=null where hazard=t.hazard_id;
    end if;
    kind:=case when accepted then 'reopen_approved' else 'reopen_rejected' end;
  else raise exception 'BAD_REQUEST'; end if;
  perform civic_private.event(t.id,a.id,kind,note);
  if rec_id is not null then return jsonb_build_object('id',rec_id); end if;
  return to_jsonb(t);
end $$;

-- The lock covers the first attempt too, when there is no receipt row to lock.
-- Always re-check the marker gate, including for the two derivative requests.
create function public.civic_publication(hid uuid, asset text)
returns jsonb language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select case
 when asset='detail' then jsonb_build_object(
   'id',h.id,'category',h.category,'city',h.city,'status',t.status,'created_at',h.created_at,
   'precision',coalesce(p.mode,'generalised'),'latitude',extensions.st_y(h.public_point),
   'longitude',extensions.st_x(h.public_point),'summary',p.summary,
   'ward',case when p.mode='exact' then h.ward end,
   'department',case when p.mode is not null then d.name end,
   'resolve_due_at',case when p.mode is not null then t.resolve_due_at end,
   'closed_at',case when p.mode is not null then t.closed_at end,
   'photo',p.masks is not null,'repair',pr.id is not null)
 when asset='photo' and p.masks is not null then
   jsonb_build_object('key',m.object_key,'masks',p.masks)
 when asset='repair' and pr.id is not null then
   jsonb_build_object('key',m.object_key,'masks',p.repair_masks)
 end
 from hazards h join reports r on h.original_report_id=r.id
 join tickets t on t.hazard_id=h.id
 join civic_private.areas z on z.city=h.city and z.enabled
 left join civic_private.publications p on p.hazard=h.id
 left join departments d on d.id=t.department_id and not d.legacy
 left join proofs pr on pr.id=p.repair and pr.ticket_id=t.id and pr.status='approved' and t.status='closed'
 left join media m on m.id=case asset when 'photo' then r.photo_id when 'repair' then pr.media_id end and not m.retiring
 where h.id=hid and h.published_at is not null and not r.legacy and not t.legacy and r.status='approved'
$$;

-- Bound expensive image work independently of cheap map reads. Separate
-- namespaces prevent anonymous reads from exhausting reviewer capacity.
create function public.civic_render_allow(client_key text, preview boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare tick timestamptz:=date_trunc('minute',clock_timestamp());
 prefix text:=case when preview then 'preview:' else 'photo:' end; n integer;
begin
 if client_key is null or length(client_key)<>64 or preview is null then raise exception 'BAD_REQUEST'; end if;
 delete from civic_private.map_windows where bucket<tick-interval '2 minutes';
 insert into civic_private.map_windows as w values(tick,prefix||client_key,1)
 on conflict(bucket,client) do update set hits=w.hits+1 returning hits into n;
 if n>(case when preview then 60 else 24 end) then return false; end if;
 insert into civic_private.map_windows as w values(tick,prefix||'global',1)
 on conflict(bucket,client) do update set hits=w.hits+1 returning hits into n;
 return n<=120;
end $$;
revoke all on function public.civic_render_allow(text,boolean) from public,anon,authenticated;
grant execute on function public.civic_render_allow(text,boolean) to service_role;

-- event_timeline already covers (ticket_id,created_at) in either direction.
-- Filter before LIMIT. All orderings use descending numeric key, id as tiebreaker.
create function public.civic_search(subject_id uuid, resource text, state_filter text,
 before_key numeric, before_id uuid, page_size int, filters jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare a demo_identities:=civic_private.subject(subject_id); result jsonb;
begin
 if page_size is null or page_size not between 1 and 100 or resource not in ('reports','tickets')
 then raise exception 'BAD_REQUEST'; end if;
 if resource='reports' and a.role not in ('citizen','verifier') then raise exception 'FORBIDDEN'; end if;
 with cases as (
 select r.id rid,t.id tid,case resource when 'reports' then r.id else t.id end id,
   case resource when 'reports' then r.created_at else t.created_at end created,
   r.reviewed_at,t.closed_at,t.escalated,t.status,coalesce(t.acknowledged_at is null,false) needs_ack,
   t.ack_due_at,t.resolve_due_at,r.status report_state
 from reports r left join hazards h on r.id=h.original_report_id
 left join tickets t on t.hazard_id=h.id and not t.legacy
 where not r.legacy and
 case resource when 'reports' then (a.role='verifier' or r.citizen_id=a.id)
 -- Equivalent to civic_private.visible using the already joined owner.
 else t.id is not null and case a.role
   when 'citizen' then r.citizen_id=a.id
   when 'staff' then t.department_id=a.department_id
   when 'supervisor' then t.escalated or t.id in (select ticket_id from complaints)
   else a.role in ('verifier','admin') end end
 and (state_filter is null or case resource when 'reports' then r.status::text else t.status::text end=state_filter
   or (resource='tickets' and state_filter='reopen_pending' and t.id in
     (select ticket_id from reopen_requests where status='pending')))
 and (not filters?'category' or coalesce(h.category,r.category)::text=filters->>'category')
 and (not filters?'day' or (r.created_at at time zone 'Asia/Kolkata')::date=(filters->>'day')::date)
 and (not filters?'stage' or filters->>'stage' in (r.status::text,t.status::text))
 and case filters->>'view'
   when 'escalated' then t.escalated
   when 'overdue' then t.closed_at is null and t.resolve_due_at<now()
   when 'reassignable' then t.escalated and t.status in ('assigned','acknowledged','in_progress')
   else true end
 and (not filters?'q' or strpos(lower(concat_ws(' ',r.id,t.id,r.ward,r.city,
   case when r.city='bardhaman' then 'Burdwan' end,r.description,r.status,
   replace(t.status::text,'_',' '),t.priority,replace(coalesce(h.category,r.category)::text,'_',' '))),
   lower(filters->>'q'))>0 or (filters->'matches')?coalesce(h.category,r.category)::text)
 ), activity as (
 select ticket_id,max(created_at) as last_event from ticket_events
 where filters->>'sort'='updated' and a.role<>'staff' group by ticket_id
 ), ranked as (
 select cases.*,case
 when a.role='staff' then (case when closed_at is not null then -2e11 when escalated then 1e11 else 0 end)
   -extract(epoch from coalesce(case when needs_ack then ack_due_at end,resolve_due_at,created))
 when filters->>'sort'='oldest' then -extract(epoch from created)
 when filters->>'sort'='updated' then extract(epoch from greatest(created,reviewed_at,last_event))
 when filters->>'sort'='status' then (case when status='closed' then 0 when report_state='pending' then 3
   when report_state='rejected' then 1 else 2 end)*1e11+extract(epoch from created)
 else extract(epoch from created) end k from cases left join activity on activity.ticket_id=cases.tid
 ), slice as (
 select * from ranked where before_key is null or (k,id)<(before_key,before_id)
 order by k desc,id desc limit page_size+1
 )
 select coalesce(jsonb_agg(jsonb_build_object('sort_key',s.k::text,'item',
   case resource when 'reports' then (to_jsonb(r)-'location'-'legacy'-'request_id') ||
     jsonb_build_object('ticket_id',t.id,'public_id',case when h.published_at is not null then h.id end)
   else (to_jsonb(t)-'legacy') || jsonb_build_object('category',h.category,'city',h.city,'ward',h.ward,
     'publication_reviewed',h.published_at is not null and p.hazard is not null) end)
   order by s.k desc,s.id desc),'[]') into result
 from slice s join reports r on r.id=s.rid left join tickets t on t.id=s.tid
 left join hazards h on h.id=t.hazard_id left join civic_private.publications p on p.hazard=h.id;
 return result;
end $$;
revoke all on function public.civic_profile(uuid,jsonb),public.civic_publication(uuid,text),
 public.civic_search(uuid,text,text,numeric,uuid,int,jsonb) from public,anon,authenticated;
grant execute on function public.civic_profile(uuid,jsonb),public.civic_publication(uuid,text),
 public.civic_search(uuid,text,text,numeric,uuid,int,jsonb) to service_role;
commit;
