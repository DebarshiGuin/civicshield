// Read the candidate query bodies directly. Only synthetic, rolled-back loopback data.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {sql} from "./test-auth.mjs";

const actor="20000000-0000-4000-8000-000000000001";
const base=readFileSync("supabase/migrations/20261226000200_moderation.sql","utf8")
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
