-- Disposable local automated tests only. Never mix with live records or overwrite an earlier run.
begin;
do $seed$
declare
  tbl text;
  occupied boolean;
begin
  perform pg_advisory_xact_lock(21500,1); -- also used by the deadline sweep
  if exists (select from public.demo_identities) then
    if (select count(*) from public.demo_identities where handle in
        ('citizen','citizen2','roads','drainage','verifier','supervisor','admin')) = 7
      and (select count(*) from public.departments) >= 3
      and (select count(*) from public.deadline_rules) = 3
      and (select count(*) from public.routing_rules) >= 8
      and exists (select from public.tickets t join public.hazards h on h.id=t.hazard_id
                  join public.reports r on r.id=h.original_report_id
                  where t.id='50000000-0000-4000-8000-000000000001'
                    and r.id='30000000-0000-4000-8000-000000000001'
                    and exists(select from public.ticket_events where ticket_id=t.id)) then
      raise notice 'Demo seed already present. No changes made.';
      return;
    end if;
    raise exception 'Unrecognized or incomplete demo seed. Stop and inspect.';
  end if;

  foreach tbl in array array['departments','routing_rules','media','reports',
      'hazards','tickets','proofs','ticket_events','escalations','complaints','reopen_requests',
      'operation_receipts'] loop
    execute format('select exists (select from public.%I)',tbl) into occupied;
    if occupied then raise exception 'Refusing to seed a nonempty database'; end if;
  end loop;
  if exists (select from storage.objects where bucket_id='civicshield-media') then
    raise exception 'Refusing to seed with existing media';
  end if;

insert into public.departments(id,name) values
 ('10000000-0000-4000-8000-000000000001','Demo Roads'),('10000000-0000-4000-8000-000000000002','Demo Drainage'),('10000000-0000-4000-8000-000000000003','Demo Electrical');
alter table public.demo_identities alter column active set default false;
insert into public.demo_identities(id,handle,name,role,department_id) values
 ('20000000-0000-4000-8000-000000000001','citizen','Demo Citizen','citizen',null),
 ('20000000-0000-4000-8000-000000000002','citizen2','Other Demo Citizen','citizen',null),
 ('20000000-0000-4000-8000-000000000003','verifier','Demo Verifier','verifier',null),
 ('20000000-0000-4000-8000-000000000004','roads','Demo Roads Staff','staff','10000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000005','drainage','Demo Drainage Staff','staff','10000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000006','supervisor','Demo Supervisor','supervisor',null),
 ('20000000-0000-4000-8000-000000000007','admin','Demo Admin','admin',null);
alter table public.demo_identities alter column active set default true;
update civic_private.areas set enabled=true,provenance='Test only',approved_by='CI',approved_at=now(),
 boundary=extensions.st_multi(extensions.st_makeenvelope(87.2,23.4,87.4,23.6,4326)) where city='durgapur';
insert into civic_private.wards values
 ('durgapur','demo-1',extensions.st_multi(extensions.st_makeenvelope(87.3,23.51,87.32,23.53,4326)),'Test only'),
 ('durgapur','inactive',extensions.st_multi(extensions.st_makeenvelope(87.3,23.54,87.32,23.56,4326)),'Test only');
insert into public.routing_rules(city,ward,category,department_id)
select city, 'demo-1', category, department_id from (values ('durgapur'::public.city),('bardhaman'::public.city)) c(city)
cross join (values ('pothole'::public.category,'10000000-0000-4000-8000-000000000001'::uuid),('manhole','10000000-0000-4000-8000-000000000002'),('drain','10000000-0000-4000-8000-000000000002'),('wiring','10000000-0000-4000-8000-000000000003')) r(category,department_id);

-- Seeded historical overdue case has no photo. Clearly labeled fixture; live submissions must have real media.
insert into public.reports(id,citizen_id,request_id,city,ward,category,description,latitude,longitude,source,status,reviewed_by,review_reason,reviewed_at,created_at) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','durgapur','demo-1','pothole','Synthetic overdue example (no photo).',23.52,87.31,'manual','approved','20000000-0000-4000-8000-000000000003','Demo seed',now()-interval '8 days',now()-interval '9 days');
insert into public.hazards(id,original_report_id,city,ward,category,location)
select '40000000-0000-4000-8000-000000000001',id,city,ward,category,location from public.reports where id='30000000-0000-4000-8000-000000000001';
insert into public.tickets(id,hazard_id,department_id,priority,status,assigned_at,ack_due_at,resolve_due_at,created_at) values
 ('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','medium','assigned',now()-interval '8 days',now()-interval '7 days',now()-interval '1 day',now()-interval '8 days');
insert into public.ticket_events(ticket_id,actor_id,kind,description,created_at) values ('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','assigned','Synthetic overdue ticket',now()-interval '8 days');
end $seed$;
commit;
