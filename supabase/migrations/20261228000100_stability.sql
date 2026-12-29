begin;
set local lock_timeout='5s';

-- Serialize edits on the actor, only writing the requested section. Keep the
-- previous full form valid for clients already running during the upgrade.
create or replace function public.civic_profile(subject_id uuid, changes jsonb)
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
   if jsonb_typeof(changes)<>'object' or changes='{}'::jsonb
     or changes-array['name','city','appearance'] <> '{}'::jsonb
     or (changes?'city')<>(changes?'appearance') then raise exception 'BAD_REQUEST'; end if;
   if changes?'name' then
     if jsonb_typeof(changes->'name')<>'string' or length(trim(changes->>'name')) not between 2 and 60
       or changes->>'name' ~ '[[:cntrl:]<>]' then raise exception 'BAD_REQUEST'; end if;
     if a.role<>'citizen' and (not changes?'city' or a.name<>changes->>'name') then
       raise exception 'FORBIDDEN';
     end if;
     if a.role='citizen' then
       update demo_identities set name=trim(changes->>'name') where id=a.id returning * into a;
     end if;
   end if;
   if changes?'city' then
     if coalesce(changes->>'city','') not in ('durgapur','bardhaman')
        or coalesce(changes->>'appearance','') not in ('system','light','dark') then
       raise exception 'BAD_REQUEST';
     end if;
     insert into civic_private.preferences values(a.id,(changes->>'city')::city,changes->>'appearance')
     on conflict(actor) do update set city=excluded.city,appearance=excluded.appearance;
   end if;
 end if;
 select * into p from civic_private.preferences where actor=a.id;
 return jsonb_build_object('name',a.name,'email',mail,'role',a.role,
    'configured',p.actor is not null,'city',coalesce(p.city,'durgapur'),'appearance',coalesce(p.appearance,'system'));
end $$;

-- Return names only to the administrator. Never return ward geometry.
create or replace function public.civic_catalog(subject_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog,public,pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id);
begin
  return jsonb_build_object(
    'departments',coalesce((select jsonb_agg(to_jsonb(d)-'legacy' order by d.name) from departments d where not legacy),'[]'),
    'wards',coalesce((select jsonb_agg(jsonb_build_object('city',w.city,'ward',w.ward) order by w.city,w.ward)
      from civic_private.wards w where a.role='admin'),'[]'),
    'rules',coalesce((select jsonb_agg(to_jsonb(r)-'legacy' order by r.id) from routing_rules r where not legacy and a.role='admin'),'[]'),
    'deadlines',coalesce((select jsonb_agg(x order by x.priority) from deadline_rules x),'[]'));
end $$;

create or replace function public.civic_manage(subject_id uuid, op text, body jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  a demo_identities:=civic_private.subject(subject_id);
  target uuid:=(body->>'id')::uuid; dept departments; rule routing_rules; deadline deadline_rules;
begin
  if a.role<>'admin' then raise exception 'FORBIDDEN'; end if;
  case op
  when 'departments' then
    if length(btrim(body->>'name')) not between 2 and 100 then raise exception 'BAD_REQUEST'; end if;
    if target is null then
      insert into departments(name,active) values(btrim(body->>'name'),(body->>'active')::boolean)
        returning * into dept;
    else
      update departments set name=btrim(body->>'name'),active=(body->>'active')::boolean
        where id=target and not legacy returning * into dept;
      if not found then raise exception 'NOT_FOUND'; end if;
    end if;
    return to_jsonb(dept)-'legacy';
  when 'rules' then
    perform 1 from departments where id=(body->>'department_id')::uuid and active for share;
    if not found then raise exception 'NOT_FOUND'; end if;
    perform 1 from civic_private.wards w where w.city=(body->>'city')::city
      and w.ward=btrim(body->>'ward') and w.ward<>'unmapped' for share;
    if not found then raise exception 'UNKNOWN_WARD'; end if;
    if target is null then
      insert into routing_rules(city,ward,category,department_id)
      values((body->>'city')::city,btrim(body->>'ward'),(body->>'category')::category,(body->>'department_id')::uuid)
      returning * into rule;
    else
      update routing_rules set city=(body->>'city')::city,ward=btrim(body->>'ward'),
        category=(body->>'category')::category,department_id=(body->>'department_id')::uuid
        where id=target and not legacy returning * into rule;
      if not found then raise exception 'NOT_FOUND'; end if;
    end if;
    return to_jsonb(rule)-'legacy';
  when 'deadlines' then
    insert into deadline_rules(priority,ack_hours,resolve_hours)
      values((body->>'priority')::priority,(body->>'ack_hours')::int,(body->>'resolve_hours')::int)
      on conflict(priority) do update set ack_hours=excluded.ack_hours,resolve_hours=excluded.resolve_hours
      returning * into deadline;
    return to_jsonb(deadline);
  when 'scheduler' then return civic_private.escalate(a.id);
  else raise exception 'BAD_REQUEST';
  end case;
end $$;

-- Audit descriptions are text. Preserve the full reviewer's reason without
-- consuming its 1,000-character budget with the category names.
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
      perform civic_private.event(t.id,a.id,'category_corrected',r.category::text||' → '||approved::text||': '||(body#>>'{correction,reason}'));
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
  return jsonb_build_object('report',(to_jsonb(r)-'location'-'request_id') ||
                              jsonb_build_object('approved_category',case when hid is not null then approved end),
                            'ticket',case when t.id is not null then to_jsonb(t) end);
end $$;

-- A disabled department cannot resume a closed case. Keep its completed
-- cycle for historical SLA checks and reserve the next cycle for admin assignment.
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
    if accepted then
      perform 1 from departments where id=t.department_id and active and not legacy for share;
      if found then
        t:=civic_private.assign_ticket(t,t.department_id,t.priority,true);
      else
        insert into civic_private.past_cycles(ticket_id,cycle,ack_due_at,resolve_due_at,acknowledged_at,closed_at,ended_at)
          values(t.id,t.cycle,t.ack_due_at,t.resolve_due_at,t.acknowledged_at,t.closed_at,clock_timestamp());
        perform civic_private.event(t.id,a.id,'manual_routing',
          format('Previous department %s inactive after cycle %s. Administrator assignment required.',t.department_id,t.cycle));
        update tickets set department_id=null,status='unassigned',assigned_at=null,
          acknowledged_at=null,closed_at=null,ack_due_at=null,resolve_due_at=null,
          cycle=t.cycle+1,escalated=false where id=t.id returning * into t;
      end if;
      update civic_private.publications set repair=null,repair_masks=null where hazard=t.hazard_id;
    end if;
    kind:=case when accepted then 'reopen_approved' else 'reopen_rejected' end;
  else raise exception 'BAD_REQUEST'; end if;
  perform civic_private.event(t.id,a.id,kind,note);
  if rec_id is not null then return jsonb_build_object('id',rec_id); end if;
  return to_jsonb(t);
end $$;

-- Preserve the submitted category, expose the approved one separately.
-- Filters use the effective category. Free-text lookup can find either label.
create or replace function public.civic_tickets(subject_id uuid, target uuid default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id); item jsonb;
begin
  if target is null then
    return (select coalesce(jsonb_agg(q order by q.created_at desc,q.id),'[]') from
      (select t.* from tickets t where civic_private.visible(a,t)
       order by t.created_at desc,t.id limit 100) q);
  end if;
  select jsonb_build_object(
    'ticket',to_jsonb(t) || jsonb_build_object('category',h.category,'city',h.city,'ward',h.ward),
    'report',(to_jsonb(r)-'location'-'request_id') || jsonb_build_object('approved_category',h.category),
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

create or replace function public.civic_search(subject_id uuid, resource text, state_filter text,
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
   when 'overdue' then t.closed_at is null and (t.resolve_due_at<now()
     or (t.acknowledged_at is null and t.ack_due_at<now()))
   when 'reassignable' then t.escalated and t.status in ('assigned','acknowledged','in_progress')
   else true end
 and (not filters?'q' or strpos(lower(concat_ws(' ',r.id,t.id,r.ward,r.city,replace(r.category::text,'_',' '),
   case when r.city='bardhaman' then 'Burdwan' end,r.description,r.status,
   replace(t.status::text,'_',' '),t.priority,replace(coalesce(h.category,r.category)::text,'_',' '))),
   lower(filters->>'q'))>0 or (filters->'matches')?coalesce(h.category,r.category)::text
   or (filters->'matches')?r.category::text)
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
     jsonb_build_object('approved_category',h.category,'ticket_id',t.id,'public_id',case when h.published_at is not null then h.id end)
   else (to_jsonb(t)-'legacy') || jsonb_build_object('category',h.category,'city',h.city,'ward',h.ward,
     'publication_reviewed',h.published_at is not null and p.hazard is not null) end)
   order by s.k desc,s.id desc),'[]') into result
 from slice s join reports r on r.id=s.rid left join tickets t on t.id=s.tid
 left join hazards h on h.id=t.hazard_id left join civic_private.publications p on p.hazard=h.id;
 return result;
end $$;

-- Only lock tickets with a still-unrecorded miss. Re-evaluate under
-- the ticket lock and keep the unique constraint as backstop.
create or replace function civic_private.escalate(who uuid)
returns jsonb language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare
  origin text:=case when who is null then 'cron' else 'manual' end;
  run uuid; item tickets; missed record; total integer:=0; ts timestamptz;
begin
  -- Serialize manual and cron sweeps, then lock candidates in the same order.
  perform pg_advisory_xact_lock(21500,1);
  ts:=clock_timestamp();
  insert into scheduler_runs(source,actor_id,started_at) values(origin,who,ts) returning id into run;
  for item in select t.* from tickets t where not t.legacy and (
    (t.ack_due_at < coalesce(t.acknowledged_at,ts) and not exists (
      select from escalations e where (e.ticket_id,e.cycle,e.deadline_kind)=(t.id,t.cycle,'ack')))
    or (t.resolve_due_at < coalesce(t.closed_at,ts) and not exists (
      select from escalations e where (e.ticket_id,e.cycle,e.deadline_kind)=(t.id,t.cycle,'resolution')))
    or t.id in (
      select c.ticket_id from civic_private.past_cycles c
      where (c.ack_due_at < coalesce(c.acknowledged_at,c.ended_at) and not exists (
        select from escalations e where (e.ticket_id,e.cycle,e.deadline_kind)=(c.ticket_id,c.cycle,'ack')))
      or (c.resolve_due_at < coalesce(c.closed_at,c.ended_at) and not exists (
        select from escalations e where (e.ticket_id,e.cycle,e.deadline_kind)=(c.ticket_id,c.cycle,'resolution'))))
    ) order by t.id for update
  loop
    for missed in
      with cycles as (
        select item.cycle as cycle,item.ack_due_at as ack_due,item.resolve_due_at as resolve_due,
               coalesce(item.acknowledged_at,ts) as ack_end,coalesce(item.closed_at,ts) as resolution_end
        union all
        select c.cycle,c.ack_due_at,c.resolve_due_at,coalesce(c.acknowledged_at,c.ended_at),coalesce(c.closed_at,c.ended_at)
        from civic_private.past_cycles c where c.ticket_id=item.id
      )
      insert into escalations(ticket_id,cycle,deadline_kind,due_at,source,created_at)
        select item.id,c.cycle,d.kind,d.due,origin,clock_timestamp() from cycles c
        cross join lateral (values ('ack',c.ack_due,c.ack_end),('resolution',c.resolve_due,c.resolution_end)) d(kind,due,done)
        where d.due<d.done order by c.cycle,d.due
        on conflict(ticket_id,cycle,deadline_kind) do nothing returning cycle,deadline_kind
    loop
      if missed.cycle=item.cycle then update tickets set escalated=true where id=item.id; end if;
      perform civic_private.event(item.id,who,'deadline_missed',
        format('Missed %s deadline in cycle %s (%s)',missed.deadline_kind,missed.cycle,origin));
      total:=total+1;
    end loop;
  end loop;
  update scheduler_runs set finished_at=clock_timestamp(),escalations_created=total where id=run;
  return jsonb_build_object('run_id',run,'source',origin,'escalations_created',total);
end $$;

-- A claim locks the same row as evidence linking and excludes historical
-- references. A remote write that timed out gets an hour to settle.
alter table public.media add column cleanup_after timestamptz;
create index media_retirement_order on public.media(created_at,id);

create or replace function public.civic_retire(subject_id uuid, failed_id uuid default null)
returns table(id uuid, object_key text) language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare m media;
begin
  if subject_id is not null then perform civic_private.subject(subject_id); end if;
  if failed_id is not null then
    select * into m from media x where x.id=failed_id and x.uploader_id=subject_id
      and not x.retiring for update;
    if found and not exists(select from reports where photo_id=m.id)
       and not exists(select from proofs where media_id=m.id) then
      update media x set retiring=true,cleanup_after=clock_timestamp()+interval '1 hour' where x.id=m.id;
    end if;
    return;
  end if;
  for m in select x.* from media x where (subject_id is null or x.uploader_id=subject_id)
    and (x.retiring or x.created_at < now()-interval '24 hours')
    and (x.cleanup_after is null or x.cleanup_after<=now())
    and not exists(select from reports r where r.photo_id=x.id)
    and not exists(select from proofs p where p.media_id=x.id)
    order by x.cleanup_after nulls first,x.created_at,x.id
    limit (case when subject_id is null then 100 else 10 end) for update skip locked
  loop
    -- Check again in a new READ COMMITTED snapshot after obtaining the lock.
    if not exists(select from reports where photo_id=m.id)
       and not exists(select from proofs where media_id=m.id) then
      update media x set retiring=true,cleanup_after=clock_timestamp()+interval '1 hour' where x.id=m.id;
      id:=m.id; object_key:=m.object_key; return next;
    end if;
  end loop;
end $$;

-- Do not orphan a stored object if a removal only partially succeeded.
create function public.civic_finish_retirement(claims uuid[])
returns integer language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare removed integer;
begin
  if coalesce(cardinality(claims),0) not between 1 and 100 then raise exception 'BAD_REQUEST'; end if;
  delete from media x where x.id=any(claims) and x.retiring
    and not exists(select from reports where photo_id=x.id)
    and not exists(select from proofs where media_id=x.id)
    and not exists(select from storage.objects where bucket_id='civicshield-media' and name=x.object_key);
  get diagnostics removed=row_count;
  return removed;
end $$;
revoke all on function public.civic_finish_retirement(uuid[]) from public,anon,authenticated;
grant execute on function public.civic_finish_retirement(uuid[]) to service_role;
commit;
