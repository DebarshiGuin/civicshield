// Never invoke against a linked project. The preceding CLI reset stops at version nine.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {sql} from "./test-auth.mjs";

const check=`select max(version)='20261226000100' and count(*)=9
 and to_regclass('civic_private.preferences') is null
 and to_regclass('civic_private.publications') is null
 and to_regprocedure('public.civic_render_allow(text,boolean)') is null
 and not exists(select from information_schema.columns where table_schema='public'
   and table_name='hazards' and column_name='location_withheld')
 and exists(select from pg_enum where enumtypid='public.category'::regtype and enumlabel='facility')
 from supabase_migrations.schema_migrations;`;
assert.equal(sql(check),"t");
const original=readFileSync("supabase/migrations/20261226000200_moderation.sql","utf8");
assert.match(original,/^begin;[\s\S]*commit;\s*$/);
const input=original.replace(/commit;\s*$/,"select 1/0;\ncommit;");
const result=spawnSync("docker",["exec","-i","supabase_db_civicshield","psql","-X","-U","postgres","-d","postgres",
  "-v","ON_ERROR_STOP=1","-Atq"],{input,encoding:"utf8"});
assert.equal(result.status,3);
assert.match(result.stderr,/division by zero/);
assert.equal(sql(check),"t");
console.log("Verified injected pre-commit failure rolls back version ten and retains version nine");
