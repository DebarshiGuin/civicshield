begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();

create function pg_temp.who(h text) returns uuid language sql as
  $$ select id from demo_identities where handle=h $$;
create function pg_temp.act(h text, operation text, payload jsonb) returns jsonb language sql as
  $$ select civic_workflow(pg_temp.who(h),operation,'50000000-0000-4000-8000-000000000001',payload) $$;

select is(civic_profile(pg_temp.who('citizen'),'{"name":"Local writer"}')->>'configured','false',
 'editing identity does not implicitly opt in to account defaults');
select is(civic_profile(pg_temp.who('citizen'),'{"city":"bardhaman","appearance":"light"}')->>'name',
 'Local writer','scoped preference save preserves profile');
select throws_ok($$select civic_profile(pg_temp.who('citizen'),'{"role":"admin"}')$$,
 'P0001','BAD_REQUEST','reject unknown profile fields');
select throws_ok($$select civic_profile(pg_temp.who('verifier'),'{"name":"Administrator"}')$$,
 'P0001','FORBIDDEN','authority cannot rename');
select is(jsonb_array_length(civic_catalog(pg_temp.who('admin'))->'wards'),2,'admin sees imported wards');
select is(jsonb_array_length(civic_catalog(pg_temp.who('citizen'))->'wards'),0,'ward catalog restricted');
select throws_ok($$select civic_manage(pg_temp.who('admin'),'rules',jsonb_build_object(
  'city','bardhaman','ward','inactive','category','pothole',
  'department_id',(select department_id from demo_identities where handle='roads')))$$,
  'P0001','UNKNOWN_WARD','reject ward from another city');
select is((select count(*)::int from routing_rules),8,'old routing rules retained');

-- Closed after both deadlines, then reopened before a sweep could observe the misses.
update tickets set status='closed', cycle=50, acknowledged_at=now()-interval '2 days', closed_at=now();
select is(jsonb_array_length(civic_search(pg_temp.who('supervisor'),'tickets',null,null,null,10,
 '{"view":"overdue"}')),0,'a late closure is not currently overdue');
update departments set active=false where id=(select department_id from tickets);
create temp table appeal as select pg_temp.act('citizen','reopen',jsonb_build_object(
  'request_id',gen_random_uuid(),'reason','Still hazardous')) as item;
create temp table approval as select jsonb_build_object('request_id',gen_random_uuid(),
  'decision','approve','reason','Review confirmed','reopen_id',item->>'id') as body from appeal;
select is(pg_temp.act('verifier','reopenReview',(select body from approval))->>'status','unassigned',
  'retired department sends reopening to admin');
select is(pg_temp.act('verifier','reopenReview',(select body from approval))->>'status','unassigned',
  'receipt can be replayed without starting another cycle');
select ok((select department_id is null and not escalated and cycle=51 and ack_due_at is null
  and resolve_due_at is null and closed_at is null from tickets),'no invented assignment or deadline');
select is((select count(*)::int from civic_private.past_cycles where cycle=50 and closed_at is not null),1,
  'one completed SLA cycle retained');
select is((select count(*)::int from ticket_events where kind='manual_routing' and actor_id=pg_temp.who('verifier')),1,
  'manual recovery logged under the reviewer');
select is(civic_private.escalate(null)->>'escalations_created','2','recover both unswept historical misses');
select is(civic_private.escalate(null)->>'escalations_created','0','duplicate historical sweep has no effect');
select ok(not (select escalated from tickets),'past misses do not escalate the new cycle');
select throws_ok($$select pg_temp.act('admin','assign',jsonb_build_object('request_id',gen_random_uuid(),
  'reason','Forbidden assignment','priority','low',
  'department_id',(select department_id from demo_identities where handle='roads')))$$,
  'P0001','CONFLICT','inactive department cannot be assigned');
select is(pg_temp.act('admin','assign',jsonb_build_object('request_id',gen_random_uuid(),
  'reason','Alternate team','priority','low',
  'department_id',(select department_id from demo_identities where handle='drainage')))->>'status',
  'assigned','administrator can recover the case');
select ok((select cycle=51 and resolve_due_at>ack_due_at and assigned_at is not null from tickets),
  'one new assignment cycle with fresh deadlines');
update tickets set assigned_at=now()-interval '2 hours', ack_due_at=now()-interval '1 hour';
select is(jsonb_array_length(civic_search(pg_temp.who('admin'),'tickets',null,null,null,10,
 '{"view":"overdue"}')),1,'overdue includes an open missed acknowledgement');
select is(civic_private.escalate(null)->>'escalations_created','1','new ack miss still escalates');

select ok(not has_function_privilege('anon','public.civic_finish_retirement(uuid[])','execute')
  and not has_function_privilege('authenticated','public.civic_retire(uuid,uuid)','execute'),
  'maintenance is server only');
create temp table assets as select gen_random_uuid() id, n from generate_series(1,3) n;
insert into media(id,uploader_id,purpose,object_key,mime_type,size_bytes,created_at)
 select id,pg_temp.who('citizen'),'report',pg_temp.who('citizen')::text||'/'||id::text||'.jpg',
 'image/jpeg',100,case when n=1 then now() else now()-interval '2 days' end from assets;
update reports set photo_id=(select id from assets where n=2);
select is((select id from civic_retire(null,null)),(select id from assets where n=3),
 'only expired unlinked evidence is eligible');
select is((select count(*)::int from civic_retire(null,null)),0,'failed worker leases do not overlap');
update media set cleanup_after=now()-interval '1 second' where retiring;
select is((select count(*)::int from civic_retire(null,null)),1,'stale claim is retryable');
select is(civic_finish_retirement(array(select id from assets)),1,'finish checks claim and references');
select is((select count(*)::int from media),2,'linked and fresh assets survive');
select * from finish();
rollback;
