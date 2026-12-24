begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();

select is((select label from civic_private.areas where city='bardhaman'),'Burdwan','stable slug and new display label');
select ok((select not enabled and boundary is null from civic_private.areas where city='bardhaman'),
  'viewport alone is not coverage');
select throws_ok($$update civic_private.areas set enabled=true where city='bardhaman'$$,
  '23514',null,'no activation without a polygon');
select throws_ok($$update civic_private.areas set enabled=true,
  boundary=st_multi(st_geomfromtext('POLYGON((87.8 23.2,87.9 23.2,87.8 23.3,87.8 23.2))',4326))
  where city='bardhaman'$$,'23514',null,'no activation without provenance and approval');
select throws_ok($$update civic_private.areas set boundary=st_geomfromtext('MULTIPOLYGON EMPTY',4326)
  where city='bardhaman'$$,'23514',null,'empty boundary rejected');
select ok(not has_function_privilege('service_role','civic_private.withdraw_publication(uuid,text)','execute'),
  'no app role can withdraw via private function');
select ok(not has_table_privilege('service_role','public.complaints','INSERT,UPDATE,DELETE'),
  'direct complaint writes revoked');
select ok(not has_table_privilege('service_role','public.media','INSERT,UPDATE'),
  'direct media metadata edits revoked');
select ok(not has_table_privilege('service_role','public.routing_rules','INSERT,UPDATE,DELETE'),
  'no direct configuration writes');

insert into departments(name,active,legacy) values ('Archive collision',false,true);
insert into routing_rules(city,ward,category,department_id,legacy)
 select 'bardhaman','audit','drain',id,true from departments where name='Archive collision' and legacy;
insert into departments(name) values ('Archive collision');
insert into routing_rules(city,ward,category,department_id)
 select 'bardhaman','audit','drain',id from departments where name='Archive collision' and not legacy;
select is((select count(*)::int from routing_rules where city='bardhaman' and ward='audit'),2,
  'new rules can reuse archived keys while retaining historical data');
select throws_ok($$insert into departments(name) values ('Archive collision')$$,
  '23505',null,'duplicate live department still blocked');
select throws_ok($$insert into routing_rules(city,ward,category,department_id)
 select city,ward,category,department_id from routing_rules where ward='audit' and not legacy$$,
  '23505',null,'duplicate live route still blocked');
select throws_ok($$update departments set active=false where id=(select department_id from tickets limit 1)$$,
  'P0001','DEPARTMENT_HAS_WORK','cannot strand assigned work');
select ok((select active from departments where id=(select department_id from tickets limit 1)),
 'failed deactivation preserves staff access');
select * from finish();
rollback;
