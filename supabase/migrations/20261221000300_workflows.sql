begin;

-- Only the workflow owner can insert audit records. Application credentials
-- cannot rewrite earlier events or receipts through the table API.
revoke insert,update,delete,truncate on public.ticket_events,public.operation_receipts,
 public.scheduler_runs,public.escalations from service_role;

create function civic_private.event(tid uuid, who uuid, event_kind text, note text)
returns void language sql set search_path = pg_catalog, public, pg_temp as $$
  insert into ticket_events(ticket_id,actor_id,kind,description,created_at)
    values(tid,who,event_kind,note,clock_timestamp())
$$;

-- Preserve the actual completion timestamps if a cycle changes before Cron runs.
create table civic_private.past_cycles (
  ticket_id uuid not null references public.tickets, cycle integer not null,
  ack_due_at timestamptz not null, resolve_due_at timestamptz not null,
  acknowledged_at timestamptz, closed_at timestamptz, ended_at timestamptz not null,
  primary key(ticket_id,cycle)
);

create function civic_private.assign_ticket(t public.tickets, dept uuid, level_name public.priority,
                                           reopening boolean default false)
returns public.tickets language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare rules deadline_rules; ts timestamptz;
begin
  perform 1 from departments where id=dept and active for share;
  if not found then raise exception 'CONFLICT'; end if;
  select * into rules from deadline_rules where priority=level_name for share;
  if not found then raise exception 'CONFLICT'; end if;
  ts:=clock_timestamp();
  if t.status<>'unassigned' then
    insert into civic_private.past_cycles values
      (t.id,t.cycle,t.ack_due_at,t.resolve_due_at,t.acknowledged_at,t.closed_at,ts);
    t.cycle:=t.cycle+1;
  end if;
  update tickets set department_id=dept, priority=level_name, assigned_at=ts,
    cycle=t.cycle, escalated=false, closed_at=null,
    acknowledged_at=case when reopening then ts end,
    status=case when reopening then 'in_progress'::ticket_status else 'assigned'::ticket_status end,
    ack_due_at=ts+make_interval(hours=>rules.ack_hours),
    resolve_due_at=ts+make_interval(hours=>rules.resolve_hours)
  where id=t.id returning * into t;
  return t;
end $$;

create function civic_private.report_action(a public.demo_identities, op text, target uuid, body jsonb)
returns jsonb language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare r reports; t tickets; hid uuid; dept uuid; loc jsonb:=body->'location';
begin
  if op='reportCreate' then
    perform civic_private.evidence((body->>'photo_id')::uuid,a.id,'report',null);
    insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source,accuracy_m,photo_id)
    values(a.id,(body->>'request_id')::uuid,(body->>'city')::city,btrim(body->>'ward'),
      (body->>'category')::category,btrim(body->>'description'),(loc->>'latitude')::float8,
      (loc->>'longitude')::float8,loc->>'source',(loc->>'accuracy_m')::float8,(body->>'photo_id')::uuid)
    returning * into r;
    return to_jsonb(r)-'location'-'request_id';
  end if;
  select * into r from reports where id=target for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.status<>'pending' or r.citizen_id=a.id then raise exception 'CONFLICT'; end if;
  if body->>'decision'='approve' then
    perform civic_private.evidence(r.photo_id,r.citizen_id,'report',null);
    insert into hazards(original_report_id,city,ward,category,location)
      values(r.id,r.city,r.ward,r.category,r.location) returning id into hid;
    insert into tickets(hazard_id) values(hid) returning * into t;
    perform civic_private.event(t.id,a.id,'report_approved',body->>'reason');
    select d.id into dept from routing_rules rr join departments d on d.id=rr.department_id
      where rr.city=r.city and rr.ward=r.ward and rr.category=r.category and d.active for share of rr,d;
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

create function civic_private.ticket_action(a public.demo_identities, op text, t public.tickets, body jsonb)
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
    kind:=case when accepted then 'reopen_approved' else 'reopen_rejected' end;
  else raise exception 'BAD_REQUEST'; end if;
  perform civic_private.event(t.id,a.id,kind,note);
  if rec_id is not null then return jsonb_build_object('id',rec_id); end if;
  return to_jsonb(t);
end $$;

-- The lock covers the first attempt too, when there is no receipt row to lock.
create function public.civic_workflow(subject_id uuid, op text, target uuid, body jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities:=civic_private.subject(subject_id); t tickets; old_result operation_receipts;
  req uuid:=(body->>'request_id')::uuid; fingerprint text; output jsonb;
begin
  if not coalesce(case a.role
    when 'citizen' then op in ('reportCreate','complaint','reopen')
    when 'verifier' then op in ('reportReview','proofReview','reopenReview')
    when 'staff' then op in ('work','proofSubmit')
    when 'supervisor' then op='assign'
    when 'admin' then op='assign' end,false) then raise exception 'FORBIDDEN'; end if;
  if req is null or (op='reportCreate')<>(target is null) then raise exception 'BAD_REQUEST'; end if;
  if op in ('reportReview','proofReview','reopenReview') and
    coalesce(body->>'decision','') not in ('approve','reject') then raise exception 'BAD_REQUEST'; end if;
  if op not in ('reportCreate','proofSubmit','work') and
    length(btrim(coalesce(body->>'reason',''))) not between 3 and 1000 then raise exception 'BAD_REQUEST'; end if;

  perform pg_advisory_xact_lock(hashtextextended(a.id::text||req::text,0));
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(op,target,body)::text,'UTF8')),'hex');
  select * into old_result from operation_receipts where actor_id=a.id and request_id=req;
  if old_result.request_id is not null and old_result.input_hash<>fingerprint then raise exception 'CONFLICT'; end if;
  if op not in ('reportCreate','reportReview') then
    select * into t from tickets where id=target for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    -- A supervisor may replay only their exact saved assignment result after
    -- reassignment takes the ticket out of scope. Never return its new state.
    if not coalesce(civic_private.visible(a,t),false) and not
       (a.role='supervisor' and op='assign' and old_result.request_id is not null) then
      raise exception 'NOT_FOUND';
    end if;
  end if;
  if old_result.request_id is not null then return old_result.result; end if;
  if op in ('reportCreate','reportReview') then
    output:=civic_private.report_action(a,op,target,body);
  else
    output:=civic_private.ticket_action(a,op,t,body);
  end if;
  insert into operation_receipts(actor_id,request_id,operation,input_hash,result) values(a.id,req,op,fingerprint,output);
  return output;
end $$;
revoke all on function public.civic_workflow(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.civic_workflow(uuid,text,uuid,jsonb) to service_role;
commit;
