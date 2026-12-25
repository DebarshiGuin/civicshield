begin;
-- No implicit claim of a v0.1 account. Foreign keys from historical events stay intact.
alter table public.demo_identities add column auth_user_id uuid unique references auth.users(id);
update public.demo_identities set active=false where auth_user_id is null;
alter table public.demo_identities add constraint active_account_link check(not active or auth_user_id is not null);
revoke insert,update,delete,truncate on public.demo_identities from service_role;
revoke execute on function public.civic_login_allowed(text) from service_role;

alter table public.departments add column legacy boolean not null default true;
alter table public.departments alter column legacy set default false;
update public.departments set active=false where legacy;
alter table public.departments add constraint legacy_inactive check(not legacy or not active);
alter table public.routing_rules add column legacy boolean not null default true;
alter table public.routing_rules alter column legacy set default false;
alter table public.reports add column legacy boolean not null default true;
alter table public.reports alter column legacy set default false;
alter table public.tickets add column legacy boolean not null default true;
alter table public.tickets alter column legacy set default false;

insert into public.deadline_rules values ('low',48,336),('medium',24,168),('high',4,24)
  on conflict(priority) do nothing;

create table civic_private.account_audit(
  id bigint generated always as identity primary key, changed_at timestamptz not null default clock_timestamp(),
  operator_name text not null default session_user, auth_id uuid not null,
  before_state jsonb not null, after_state jsonb not null, reason text not null
);
revoke all on civic_private.account_audit from public,anon,authenticated,service_role;

create function civic_private.google_user(uid uuid)
returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
 select exists(select from auth.users u join auth.identities i on i.user_id=u.id and i.provider='google'
    where u.id=uid and u.deleted_at is null and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<=now())
      and u.raw_app_meta_data->>'provider'='google')
$$;

create or replace function civic_private.subject(subject_id uuid)
returns public.demo_identities language plpgsql set search_path = pg_catalog,public,pg_temp as $$
declare a demo_identities;
begin
  select * into a from demo_identities where id=subject_id and active for share;
  if not found or not civic_private.google_user(a.auth_user_id) then raise exception 'UNAUTHENTICATED'; end if;
  if a.role='staff' then
    perform 1 from departments where id=a.department_id and active and not legacy for share;
    if not found then raise exception 'FORBIDDEN'; end if;
  end if;
  return a;
end $$;

-- Service-only. Inputs come from Supabase-verified claims, never from a request body.
create function public.civic_identity(auth_id uuid, session_uuid uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog,public,pg_temp as $$
declare a demo_identities;
begin
  if not civic_private.google_user(auth_id) or not exists (
    select from auth.sessions s join auth.mfa_amr_claims m on m.session_id=s.id
    where s.id=session_uuid and s.user_id=auth_id and m.authentication_method='oauth'
      and (s.not_after is null or s.not_after>now())
  ) then raise exception 'UNAUTHENTICATED'; end if;
  select * into a from demo_identities where auth_user_id=auth_id;
  if not found then
    insert into demo_identities(handle,name,role,auth_user_id)
      values(gen_random_uuid()::text,'Citizen','citizen',auth_id) on conflict(auth_user_id) do nothing;
    select * into a from demo_identities where auth_user_id=auth_id;
  end if;
  if not a.active then raise exception 'FORBIDDEN'; end if;
  a:=civic_private.subject(a.id);
  return to_jsonb(a)-'auth_user_id'-'active';
end $$;

-- SQL owner only. First sign in through Google, then verify the UUID in Authentication.
create function civic_private.provision(uid uuid, new_role public.demo_role, dept uuid, enabled boolean, note text)
returns void language plpgsql set search_path = pg_catalog,public,pg_temp as $$
declare prior demo_identities; updated demo_identities;
begin
  if length(btrim(coalesce(note,'')))<3 or not civic_private.google_user(uid) then raise exception 'Invalid account or reason'; end if;
  select * into strict prior from demo_identities where auth_user_id=uid for update;
  if new_role='staff' then
    perform 1 from departments where id=dept and active and not legacy for share;
    if not found then raise exception 'Invalid department'; end if;
  end if;
  update demo_identities set role=new_role, department_id=dept, active=enabled,
    name=initcap(new_role::text) where id=prior.id returning * into updated;
  insert into civic_private.account_audit(auth_id,before_state,after_state,reason)
    values(uid,to_jsonb(prior),to_jsonb(updated),note);
end $$;

create or replace function civic_private.visible(a public.demo_identities,t public.tickets)
returns boolean language sql stable set search_path = pg_catalog,public,pg_temp as $$
  select not t.legacy and case a.role
    when 'citizen' then exists(select 1 from hazards h join reports r on r.id=h.original_report_id
                               where h.id=t.hazard_id and r.citizen_id=a.id and not r.legacy)
    when 'staff' then t.department_id=a.department_id
    when 'supervisor' then t.escalated or exists(select 1 from complaints where ticket_id=t.id)
    else a.role in ('verifier','admin') end
$$;

create function public.civic_catalog(subject_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog,public,pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id);
begin
  return jsonb_build_object(
    'departments',coalesce((select jsonb_agg(to_jsonb(d)-'legacy' order by d.name) from departments d where not legacy),'[]'),
    'rules',coalesce((select jsonb_agg(to_jsonb(r)-'legacy' order by r.id) from routing_rules r where not legacy and a.role='admin'),'[]'),
    'deadlines',coalesce((select jsonb_agg(x order by x.priority) from deadline_rules x),'[]'));
end $$;

revoke all on function public.civic_identity(uuid,uuid),public.civic_catalog(uuid) from public,anon,authenticated;
grant execute on function public.civic_identity(uuid,uuid),public.civic_catalog(uuid) to service_role;
create or replace function public.civic_media_key(subject_id uuid, media_id uuid)
returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a demo_identities := civic_private.subject(subject_id); m media;
begin
  select * into m from media where id=media_id and not retiring for share;
  if not found or not civic_private.present(m) then raise exception 'NOT_FOUND'; end if;
  if m.purpose='report' and exists (
    select 1 from reports r left join hazards h on h.original_report_id=r.id left join tickets t on t.hazard_id=h.id
    where not r.legacy and r.photo_id=m.id and r.citizen_id=m.uploader_id and
      (a.role='verifier' or (a.role='citizen' and a.id=r.citizen_id)
       or (t.id is not null and civic_private.visible(a,t)))
  ) then return m.object_key; end if;
  if m.purpose='proof' and exists (
    select 1 from proofs p join tickets t on t.id=p.ticket_id
    where p.media_id=m.id and p.uploader_id=m.uploader_id and t.id=m.ticket_id and civic_private.visible(a,t)
  ) then return m.object_key; end if;
  raise exception 'NOT_FOUND';
end $$;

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
    t.ack_due_at < coalesce(t.acknowledged_at,ts) or t.resolve_due_at < coalesce(t.closed_at,ts)
    or exists(select 1 from civic_private.past_cycles c where c.ticket_id=t.id
        and (c.ack_due_at<coalesce(c.acknowledged_at,c.ended_at)
          or c.resolve_due_at<coalesce(c.closed_at,c.ended_at)))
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
    if btrim(body->>'ward')='unmapped' or length(btrim(body->>'ward')) not between 1 and 40 then raise exception 'BAD_REQUEST'; end if;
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
revoke execute on all functions in schema civic_private from public,anon,authenticated,service_role;
commit;
