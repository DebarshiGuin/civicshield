begin;
alter table public.scheduler_runs add column actor_id uuid references public.demo_identities;

create function civic_private.escalate(who uuid)
returns jsonb language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare
  origin text:=case when who is null then 'cron' else 'manual' end;
  run uuid; item tickets; missed record; total integer:=0; ts timestamptz;
begin
  -- Serialize manual and cron sweeps, then lock candidates in the same order.
  perform pg_advisory_xact_lock(21500,1);
  ts:=clock_timestamp();
  insert into scheduler_runs(source,actor_id,started_at) values(origin,who,ts) returning id into run;
  for item in select t.* from tickets t where
    t.ack_due_at < coalesce(t.acknowledged_at,ts) or t.resolve_due_at < coalesce(t.closed_at,ts)
    or exists(select 1 from civic_private.past_cycles c where c.ticket_id=t.id
        and (c.ack_due_at<coalesce(c.acknowledged_at,c.ended_at)
          or c.resolve_due_at<coalesce(c.closed_at,c.ended_at)))
    order by t.id for update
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

create function public.civic_manage(subject_id uuid, op text, body jsonb)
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
        where id=target returning * into dept;
      if not found then raise exception 'NOT_FOUND'; end if;
    end if;
    return to_jsonb(dept);
  when 'rules' then
    perform 1 from departments where id=(body->>'department_id')::uuid and active for share;
    if not found then raise exception 'NOT_FOUND'; end if;
    if length(btrim(body->>'ward')) not between 1 and 40 then raise exception 'BAD_REQUEST'; end if;
    if target is null then
      insert into routing_rules(city,ward,category,department_id)
      values((body->>'city')::city,btrim(body->>'ward'),(body->>'category')::category,(body->>'department_id')::uuid)
      returning * into rule;
    else
      update routing_rules set city=(body->>'city')::city,ward=btrim(body->>'ward'),
        category=(body->>'category')::category,department_id=(body->>'department_id')::uuid
        where id=target returning * into rule;
      if not found then raise exception 'NOT_FOUND'; end if;
    end if;
    return to_jsonb(rule);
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
revoke all on function public.civic_manage(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.civic_manage(uuid,text,jsonb) to service_role;
revoke execute on all functions in schema civic_private from public,anon,authenticated,service_role;
select cron.schedule('civicshield-deadlines','*/5 * * * *','select civic_private.escalate(null);');
commit;
