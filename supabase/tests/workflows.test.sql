begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();

select is(cardinality(enum_range(null::public.category)),19,'18 current and one legacy category');
select ok(not has_function_privilege('anon','public.civic_publication(uuid,text)','execute'),'public derivative sources unavailable to anon');
select ok(not has_function_privilege('authenticated','public.civic_profile(uuid,jsonb)','execute'),'clients cannot supply a profile actor');
select ok(not has_function_privilege('authenticated','public.civic_search(uuid,text,text,numeric,uuid,int,jsonb)','execute'),'queues are server only');
select ok((select bool_and(relrowsecurity) from pg_class where oid in
 ('civic_private.preferences'::regclass,'civic_private.publications'::regclass)),'private additions have RLS');

select ok(not has_function_privilege('anon','public.civic_workflow(uuid,text,uuid,jsonb)','execute'),'anonymous workflow denied');
select ok(not has_function_privilege('authenticated','public.civic_media_key(uuid,uuid)','execute'),'storage lookup server only');
select ok(not has_schema_privilege('service_role','civic_private','USAGE'),'scheduler internals inaccessible');
select ok(not has_table_privilege('service_role','public.ticket_events','UPDATE'),'immutable events');
select ok(exists(select from cron.job where jobname='civicshield-deadlines' and active),'cron enabled');

create function pg_temp.who(h text) returns uuid language sql as
  $$ select id from demo_identities where handle=h $$;
create function pg_temp.act(h text, operation text, payload jsonb) returns jsonb language sql as
  $$ select civic_workflow(pg_temp.who(h),operation,'50000000-0000-4000-8000-000000000001',payload) $$;
create function pg_temp.start_body() returns jsonb language sql as
  $$ select jsonb_build_object('request_id',gen_random_uuid(),'action','start','description','Synthetic work') $$;

select throws_ok($$select pg_temp.act('citizen','work',pg_temp.start_body())$$,'P0001','FORBIDDEN','role checked in transaction');
select throws_ok($$select pg_temp.act('drainage','work',pg_temp.start_body())$$,'P0001','NOT_FOUND','department isolation');
select throws_ok($$select pg_temp.act('roads','work',pg_temp.start_body())$$,'P0001','CONFLICT','cannot start before ack');
select throws_ok($$select civic_tickets(pg_temp.who('citizen2'),'50000000-0000-4000-8000-000000000001')$$,
  'P0001','NOT_FOUND','unrelated citizen denied');
select throws_ok($$select civic_manage(pg_temp.who('supervisor'),'scheduler','{}')$$,'P0001','FORBIDDEN','only admin may run manually');
select throws_ok($$select pg_temp.act('verifier','reportReview',jsonb_build_object('request_id',gen_random_uuid(),
  'decision','approve','reason','  '))$$,'P0001','BAD_REQUEST','blank review rejected');
select is((select count(*)::int from operation_receipts),0,'failed transitions do not leave receipts');

create temp table fixture as select pg_temp.start_body() || '{"action":"acknowledge"}'::jsonb as body;
select is(pg_temp.act('roads','work',(select body from fixture))->>'status','acknowledged','acknowledge');
select is(pg_temp.act('roads','work',pg_temp.start_body())->>'status','in_progress','start');
select is(pg_temp.act('roads','work',(select body from fixture))->>'status','acknowledged','retry returns original receipt');
select is((select count(*)::int from ticket_events where kind='acknowledged'),1,'exactly one ack');
select throws_ok($$select pg_temp.act('roads','work',(select body from fixture)||'{"action":"update"}'::jsonb)$$,
  'P0001','CONFLICT','cannot reuse request with changed operation body');
select throws_ok($$select pg_temp.act('roads','proofSubmit',jsonb_build_object('request_id',gen_random_uuid(),
  'photo_id',gen_random_uuid(),'description','Repair'))$$,'P0001','NOT_FOUND','no proof without evidence');
select throws_ok($$select pg_temp.act('citizen','reopen',jsonb_build_object('request_id',gen_random_uuid(),
  'reason','Persisting'))$$,'P0001','CONFLICT','cannot reopen active ticket');

-- Force an independent cycle even if the minute-based cron fired after seed.
update tickets set cycle=11,escalated=false;
select is(civic_manage(pg_temp.who('admin'),'scheduler','{}')->>'escalations_created','2','late ack and overdue resolution count');
select is(civic_private.escalate(null)->>'escalations_created','0','cron deduplicates manual work');
select is((select count(*)::int from escalations where cycle=11),2,'one per deadline');
select ok((select escalated and status='in_progress' from tickets),'escalation independent of status');
select is(pg_temp.act('supervisor','assign',jsonb_build_object('request_id',gen_random_uuid(),
 'reason','Drainage needed','priority','medium','department_id',(select department_id from demo_identities where handle='drainage')))
 ->>'status','assigned','supervisor can move escalated work');
select ok((select cycle=12 and not escalated and acknowledged_at is null from tickets),'fresh cycle after move');
select throws_ok($$select pg_temp.act('roads','work',pg_temp.start_body())$$,'P0001','NOT_FOUND','previous staff loses access');
update tickets set assigned_at=now()-interval '10 days',ack_due_at=now()-interval '9 days',
 resolve_due_at=now()-interval '3 days', acknowledged_at=now()-interval '9 days',
 closed_at=now()-interval '1 day',status='closed';
select is(civic_private.escalate(null)->>'escalations_created','1','late closure counts but exact ack does not');
select ok(exists(select from escalations where cycle=12 and source='cron' and deadline_kind='resolution'),'cron source persisted');
select ok(exists(select from scheduler_runs where source='manual' and actor_id=pg_temp.who('admin') and finished_at is not null),'manual run persisted');
select ok(not has_function_privilege('service_role','public.civic_login_allowed(text)','execute'),'demo login retired');
select ok(not has_function_privilege('authenticated','public.civic_areas()','execute'),'area reads require server');
-- Strict HTTP routing schemas must be able to reuse the returned rule unchanged.
with saved as (
 select civic_manage(pg_temp.who('admin'),'rules',jsonb_build_object('city','durgapur','ward','demo-1',
   'category','other','department_id',(select department_id from demo_identities where handle='roads'))) as rule
)
select is((select array_agg(k order by k) from jsonb_object_keys(rule) k),
 array['category','city','department_id','id','ward'],'routing response excludes archive flags') from saved;
update tickets set legacy=true;
update reports set legacy=true;
update hazards set published_at=now(), public_point=location::geometry;
select is(civic_map('durgapur',array[87,23,88,24]::float8[],null,null,null,null,100),'[]'::jsonb,'legacy hazard excluded');
select is(civic_queue(pg_temp.who('admin'),'tickets',null,null,null,100),'[]'::jsonb,'legacy ticket excluded');
select is(civic_queue(pg_temp.who('verifier'),'reports',null,null,null,100),'[]'::jsonb,'legacy report excluded');
insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source,created_at)
select pg_temp.who('citizen'),gen_random_uuid(),'durgapur','unmapped','drain','Test report',23.52,87.31,'manual',now()-interval '2 hours'
from generate_series(1,105);
with page as (select civic_queue(pg_temp.who('citizen'),'reports',null,null,null,100) as r)
select is(jsonb_array_length(r),101,'page plus one continuation record') from page;
with page as (select civic_queue(pg_temp.who('citizen'),'reports',null,null,null,100)->99 as last_item)
select is(jsonb_array_length(civic_queue(pg_temp.who('citizen'),'reports',null,
 (last_item->>'created_at')::timestamptz,(last_item->>'id')::uuid,100)),5,'remaining records with tied times') from page;
select throws_ok($$select civic_queue(pg_temp.who('admin'),'tickets',null,null,null,101)$$,'P0001','BAD_REQUEST','bounded queue');
select ok(not has_function_privilege('anon','public.civic_render_allow(text,boolean)','execute'),'image counter restricted');
select ok(civic_render_allow(repeat('b',64),false),'first derivative');
update civic_private.map_windows set hits=24 where client='photo:'||repeat('b',64);
select ok(not civic_render_allow(repeat('b',64),false),'image quota enforced');
select ok(civic_render_allow(repeat('b',64),true),'preview independent');
select ok(civic_map_allow(repeat('b',64)),'browsing independent');
select ok(civic_map_allow(repeat('a',64)),'first map request');
update civic_private.map_windows set hits=60 where client=repeat('a',64);
select ok(not civic_map_allow(repeat('a',64)),'client budget enforced');
select ok(civic_area_allow(repeat('a',64)),'area lookup independent of exhausted map quota');
select ok(not has_function_privilege('authenticated','public.civic_area_allow(text)','execute'),'area counter is private');
update reports set status='approved',reviewed_at=now(),reviewed_by=pg_temp.who('verifier'),review_reason='Checked' where not legacy;
insert into hazards(original_report_id,city,ward,category,location)
 select id,city,ward,category,location from reports where not legacy;
insert into tickets(hazard_id,created_at)
 select h.id,now() from hazards h join reports r on r.id=h.original_report_id where not r.legacy;
update tickets set status='closed',department_id=(select department_id from demo_identities where handle='roads'),
 assigned_at=now(),ack_due_at=now()+interval '1 day',resolve_due_at=now()+interval '2 days',
 acknowledged_at=now(),closed_at=now() where not legacy;
update tickets set created_at=now()-interval '2 days',status='proof_pending',closed_at=null
 where id=(select id from tickets where not legacy limit 1);
update tickets set created_at=now()-interval '3 days',status='unassigned',department_id=null,assigned_at=null,
 ack_due_at=null,resolve_due_at=null,acknowledged_at=null,closed_at=null
 where id=(select id from tickets where not legacy and status='closed' limit 1);
update tickets set created_at=now()-interval '4 days'
 where id=(select id from tickets where not legacy and status='closed' limit 1);
insert into reopen_requests(ticket_id,citizen_id,reason,request_id)
 select id,pg_temp.who('citizen2'),'Please review',gen_random_uuid() from tickets where not legacy and status='closed' order by created_at limit 1;
insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source,created_at)
 values(pg_temp.who('citizen2'),gen_random_uuid(),'durgapur','unmapped','drain','Old issue',23.52,87.31,'manual',now()-interval '5 days');
-- Exercise the current route's RPC as well as its compatibility predecessor.
with p as (select civic_search(pg_temp.who('citizen'),'tickets',null,null,null,100,'{"sort":"updated"}') as rows)
select is(jsonb_array_length(rows),101,'updated ticket search includes lookahead') from p;
with p as (select civic_search(pg_temp.who('citizen'),'tickets',null,null,null,100,'{"sort":"updated"}')->99 as last_item)
select is(jsonb_array_length(civic_search(pg_temp.who('citizen'),'tickets',null,
 (last_item->>'sort_key')::numeric,(last_item#>>'{item,id}')::uuid,100,'{"sort":"updated"}')),5,'tied activity cursor') from p;
select is(civic_search(pg_temp.who('citizen2'),'tickets',null,null,null,100,'{}'),'[]'::jsonb,'other citizen isolated');
select is(civic_search(pg_temp.who('drainage'),'tickets',null,null,null,100,'{}'),'[]'::jsonb,'other department isolated');
select is(jsonb_array_length(civic_search(pg_temp.who('verifier'),'tickets','reopen_pending',null,null,100,'{}')),1,'scoped reopen search');
select is(civic_queue(pg_temp.who('verifier'),'reports','pending',null,null,100)->0->>'description','Old issue','old pending report survives 105 newer decisions');
select is(civic_queue(pg_temp.who('admin'),'tickets','unassigned',null,null,100)->0->>'category','drain','old unassigned ticket has hazard context');
select is(jsonb_array_length(civic_queue(pg_temp.who('verifier'),'tickets','proof_pending',null,null,100)),1,'old pending proof');
select is(jsonb_array_length(civic_queue(pg_temp.who('verifier'),'tickets','reopen_pending',null,null,100)),1,'old pending reopen');
select is(jsonb_array_length(civic_queue(pg_temp.who('verifier'),'tickets','closed',null,null,100)),101,'closed history still pageable');
insert into complaints(ticket_id,citizen_id,reason,request_id)
 select (select id from tickets limit 1),pg_temp.who('citizen2'),'Issue',gen_random_uuid() from generate_series(1,10);
select throws_ok($$insert into complaints(ticket_id,citizen_id,reason,request_id)
 select id,pg_temp.who('citizen2'),'Issue',gen_random_uuid() from tickets limit 1$$,'P0001','WRITE_LIMIT','11th complaint blocked');
update complaints set created_at=now()-interval '2 hours' where citizen_id=pg_temp.who('citizen2');
select lives_ok($$insert into complaints(ticket_id,citizen_id,reason,request_id)
 select id,pg_temp.who('citizen2'),'Issue',gen_random_uuid() from tickets limit 1$$,'expired quota clears');
select ok(exists(select from ticket_events e join tickets t on t.id=e.ticket_id
 join departments d on d.id=t.department_id where e.kind='assigned' and starts_with(e.description,d.name||' · ')),
 'new assignments include a department name snapshot');
insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source)
 select pg_temp.who('citizen2'),gen_random_uuid(),'durgapur','unmapped','drain','New issue',23.52,87.31,'manual' from generate_series(1,15);
select throws_ok($$insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source)
 values(pg_temp.who('citizen2'),gen_random_uuid(),'durgapur','unmapped','drain','New issue',23.52,87.31,'manual')$$,
 'P0001','WRITE_LIMIT','16th report blocked');
insert into reopen_requests(ticket_id,citizen_id,reason,request_id)
 select id,pg_temp.who('citizen2'),'Returned',gen_random_uuid() from tickets where not legacy and status='closed'
 and id not in(select ticket_id from reopen_requests) limit 5;
select throws_ok($$insert into reopen_requests(ticket_id,citizen_id,reason,request_id)
 select id,pg_temp.who('citizen2'),'Returned',gen_random_uuid() from tickets where not legacy and status='closed'
 and id not in(select ticket_id from reopen_requests) limit 1$$,'P0001','WRITE_LIMIT','7th reopen blocked');
-- Link fixture rows to old reports to distinguish hourly limits from reservations.
do $$
declare actor uuid:=pg_temp.who('citizen'); key uuid; target uuid;
begin
 for target in select id from reports where citizen_id=actor and not legacy limit 40 loop
   key:=gen_random_uuid();
   insert into media(id,uploader_id,purpose,object_key,mime_type,size_bytes)
    values(key,actor,'report',actor::text||'/'||key::text||'.png','image/png',100);
   update reports set photo_id=key where id=target;
 end loop;
end $$;
select throws_ok($$select civic_reserve(pg_temp.who('citizen'),gen_random_uuid(),'report',null,'image/png',100)$$,
 'P0001','WRITE_LIMIT','41st upload blocked independently of unlinked reservations');
update media set created_at=now()-interval '2 days' where uploader_id=pg_temp.who('citizen');
select is(jsonb_array_length(civic_retired.rows),0,'expired linked evidence remains protected')
 from (select coalesce(jsonb_agg(m),'[]') as rows from civic_retire(pg_temp.who('citizen'),(select photo_id from reports where photo_id is not null limit 1)) m) civic_retired;
select * from finish();
rollback;
