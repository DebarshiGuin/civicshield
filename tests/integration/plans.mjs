// Read the candidate query bodies directly. Only synthetic, rolled-back loopback data.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {sql} from "./test-auth.mjs";

const actor="20000000-0000-4000-8000-000000000001";
const base=readFileSync("supabase/migrations/20261228000100_stability.sql","utf8")
  .match(/with cases as \([\s\S]*?p\.hazard=h\.id;/)[0]
  .replace("into result","")
  .replaceAll(/\ba\.id\b/g,"'"+actor+"'::uuid")
  .replaceAll(/\ba\.role\b/g,"'citizen'::text")
  .replaceAll(/\ba\.department_id\b/g,"null::uuid")
  .replaceAll(/\bresource\b/g,"'tickets'::text")
  .replaceAll(/\bstate_filter\b/g,"null::text")
  .replaceAll(/\bbefore_key\b/g,"null::numeric")
  .replaceAll(/\bbefore_id\b/g,"null::uuid")
  .replaceAll(/\bpage_size\b/g,"100");
assert.equal(sql(`select handle from demo_identities where id='${actor}'`),"citizen");
const setup=`
 begin;
 insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source,created_at)
 select '${actor}',gen_random_uuid(),'durgapur','unmapped','drain','Plan fixture',23.52,87.31,'manual',now()-interval '2 days'
 from generate_series(1,1000);
 insert into hazards(original_report_id,city,ward,category,location)
 select id,city,ward,category,location from reports where description='Plan fixture';
 insert into tickets(hazard_id)
 select h.id from hazards h join reports r on r.id=h.original_report_id where r.description='Plan fixture';
 insert into ticket_events(ticket_id,kind,description)
 select t.id,'report_approved','Local plan fixture' from tickets t cross join generate_series(1,3);
 analyze reports; analyze tickets; analyze hazards; analyze ticket_events;
`;
for (const sort of ["latest","updated"]) {
  const query=base.replaceAll(/\bfilters\b/g,`'{"sort":"${sort}"}'::jsonb`);
  const [plan]=JSON.parse(sql(setup+"explain (analyze,buffers,format json) "+query+" rollback;"));
  const indices=new Set();
  let eventLoops=0;
  function walk(node){
    if(node["Index Name"])indices.add(node["Index Name"]);
    if(node["Relation Name"]==="ticket_events")eventLoops+=node["Actual Loops"];
    for(const child of node.Plans??[])walk(child);
  }
  walk(plan.Plan);
  console.log("Queue plan",sort,"ms",plan["Execution Time"],"event scans",eventLoops,"indexes",[...indices].join(","));
}

// Exercise the previous scheduler and the upgraded one against identical
// already-escalated cycles. All benchmark data and receipts roll back.
const previous=readFileSync("supabase/migrations/20261224000100_accounts.sql","utf8")
  .match(/create or replace function civic_private\.escalate[\s\S]*?end \$\$;/)[0]
  .replace("civic_private.escalate","pg_temp.old_sweep");
const times=sql(`
 begin;
 select pg_advisory_xact_lock(21500,1);
 ${previous}
 insert into reports(citizen_id,request_id,city,ward,category,description,latitude,longitude,source,created_at)
 select '${actor}',gen_random_uuid(),'durgapur','unmapped','drain','SLA fixture',23.52,87.31,'manual',now()-interval '2 days'
 from generate_series(1,2000);
 insert into hazards(original_report_id,city,ward,category,location)
 select id,city,ward,category,location from reports where description='SLA fixture';
 insert into tickets(hazard_id,cycle)
 select h.id,4 from hazards h join reports r on r.id=h.original_report_id where r.description='SLA fixture';
 insert into civic_private.past_cycles
 select t.id,i,now()-interval '5 days',now()-interval '4 days',
        now()-interval '3 days',now()-interval '2 days',now()-interval '1 day'
 from tickets t cross join generate_series(1,3) i where t.cycle=4;
 insert into escalations(ticket_id,cycle,deadline_kind,due_at,source)
 select c.ticket_id,c.cycle,k,c.ack_due_at,'manual' from civic_private.past_cycles c
 cross join unnest(array['ack','resolution']) k;
 analyze tickets; analyze civic_private.past_cycles; analyze escalations;
 do $$
 begin
   if (pg_temp.old_sweep(null)->>'escalations_created')::int<>0
     or (civic_private.escalate(null)->>'escalations_created')::int<>0 then
     raise exception 'Unexpected duplicate miss';
   end if;
 end $$;
 explain (analyze, format json) select pg_temp.old_sweep(null);
 explain (analyze, format json) select civic_private.escalate(null);
 rollback;
`);
const elapsed=[...times.matchAll(/"Execution Time": ([\d.]+)/g)].map(m=>Number(m[1]));
assert.equal(elapsed.length,2);
console.log("Historical SLA benchmark (2,000 tickets, 6,000 prior cycles, 12,000 recorded misses), old/new ms",...elapsed);
