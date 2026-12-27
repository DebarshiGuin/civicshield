// Disposable local Supabase only, after test-seed, --prepare and the real cron tick.
// Never inject these synthetic arrangements into an operator script or hosted DB.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const activation = readFileSync("scripts/activate-pilot.sql", "utf8");
const audit = readFileSync("scripts/check-deployment.sql", "utf8").match(/do \$audit\$[\s\S]*end \$audit\$;/)[0];
assert.ok(activation.includes(audit), "Keep the standalone deployment checks in sync");
const checks = activation.slice(activation.indexOf("begin;") + 6, activation.lastIndexOf("commit;"));
assert.doesNotMatch(checks, /\bcommit\b/i);

// Replay the migration's route expansion on both disposable ward sets.
const expansion=readFileSync("supabase/migrations/20261226000200_moderation.sql","utf8")
  .match(/insert into public\.routing_rules[^;]+;/)[0];
const seed = `
do $$ begin
  if not exists (select from public.demo_identities where handle='citizen'
       and id='20000000-0000-4000-8000-000000000001') then raise exception 'Missing local test data'; end if;
end $$;
delete from civic_private.wards where provenance='Test only';
update public.routing_rules set legacy=true;
insert into public.departments(name) select 'Fixture '||i from generate_series(1,5) as i;

-- Small disconnected disks to exercise point matching and record counts only.
insert into civic_private.wards(city,ward,boundary,provenance)
select p.city, n::text, extensions.st_multi(extensions.st_buffer(
  extensions.st_setsrid(extensions.st_makepoint(p.x+n*0.0005,p.y),4326),0.0002)), 'CI AMRUT fixture only'
from (values ('durgapur'::public.city,87.29117,23.53909,43),
             ('bardhaman'::public.city,87.86755,23.24042,35)) p(city,x,y,total)
cross join lateral generate_series(0,p.total-1) n;
update civic_private.areas a set
  boundary=(select extensions.st_collect(extensions.st_geometryn(w.boundary,1))
            from civic_private.wards w where w.city=a.city),
  enabled=false, provenance='CI AMRUT fixture only',
  approved_by='Previous approval',
  approved_at=now()-interval '1 day';

with dirs as (select id,row_number() over(order by id) as n from public.departments where active)
insert into public.routing_rules(city,ward,category,department_id)
select w.city,w.ward,c.category,d.id from civic_private.wards w
cross join unnest(array['pothole','manhole','drain','wiring']::public.category[]) with ordinality c(category,num)
join dirs d on d.n=c.num+case when w.city='durgapur' then 0 else 4 end;
${expansion}
${expansion}
do $$ begin
 if (select count(*) from public.routing_rules where not legacy)<>1170
   or exists(select from public.routing_rules a join public.routing_rules b using(city,ward)
     where not a.legacy and not b.legacy and a.category in ('garbage','sewage')
        and b.category='manhole' and a.department_id<>b.department_id)
   then raise exception 'Unexpected expansion'; end if;
end $$;
`;

function exercise(body, error) {
  const result = spawnSync("docker", ["exec", "-i", "supabase_db_civicshield", "psql",
    "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq"],
    {input: "begin;\n" + seed + body + "\nrollback;", encoding: "utf8"});
  if (error) {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, error);
    return;
  }
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split("\n");
}

const [first, repeat, preserved] = exercise(checks + checks + `
  select approved_by='Previous approval' and approved_at=now()-interval '1 day'
  from civic_private.areas where city='durgapur';
`);
assert.equal(first, repeat);
assert.deepEqual(JSON.parse(first).map(area => area.reporting_enabled), [true,true]);
assert.equal(preserved, "t");

exercise("update civic_private.areas set provenance=null where city='bardhaman';" + checks, /AMRUT provenance/);
exercise("update civic_private.areas set approved_at=null where city='bardhaman';" + checks, /consistent approval/);
exercise("update public.routing_rules set category='other' where not legacy and category='wiring' and ward='2';" + checks,
  /route keys/);
exercise("update civic_private.areas set boundary=extensions.st_flipcoordinates(boundary);" + checks, /landmark/);
exercise("delete from civic_private.wards where ward='1';" + checks, /ward count/);
console.log("Pilot activation rehearsal passed twice with rollback and rejected five invalid configurations");
