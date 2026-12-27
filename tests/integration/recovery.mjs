// Disposable CLI stack only. test-auth rejects non-loopback projects.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { database, sql } from "./test-auth.mjs";

function run(command, input) {
  return execFileSync("docker",["exec","-i","supabase_db_civicshield",...command],{input,maxBuffer:32*1024*1024});
}
const archive=run(["pg_dump","-U","postgres","-Fc","-n","public","-n","civic_private","postgres"]);
assert.match(run(["pg_restore","-l"],archive).toString(),/TABLE DATA public media /);
for(const relation of ["public.media","civic_private.preferences","civic_private.publications"]){
  const table=relation.split(".")[1];
  const copy=run(["pg_restore","--data-only","-t",table,"-f","-"],archive).toString()
    .match(/^COPY (?:public|civic_private)\.\w+ [^\n]*\n[\s\S]*?^\\\.$/m)?.[0];
  assert.ok(copy);
  const replay="begin; create temporary table replay (like " + relation + ");\n"+copy.replace("COPY " + relation,"COPY replay");
  assert.equal(sql(replay+"\nselect exists(select from replay) and not exists((table replay except table " + relation + ") union all (table " + relation + " except table replay)); rollback;"),"t");
}

const bucket=database.storage.from("civicshield-media");
const keys=sql("select object_key from media where not retiring and (id in (select photo_id from reports) or id in (select media_id from proofs))").split("\n").filter(Boolean);
assert.ok(keys.length);
for (const key of keys) {
  const {data}=await bucket.download(key);
  assert.ok(data);
  const testKey="recovery/"+randomUUID()+"."+key.split(".").pop();
  const {error}=await bucket.upload(testKey,data,{contentType:data.type,upsert:false});
  assert.equal(error,null);
  try {
    const restored=await bucket.download(testKey);
    assert.ok(restored.data);
    assert.ok(Buffer.from(await restored.data.arrayBuffer()).equals(Buffer.from(await data.arrayBuffer())));
  } finally {
    assert.equal((await bucket.remove([testKey])).error,null);
  }
}
console.log("Verified disposable archive, restored media rows and compared",keys.length,"linked Storage objects");
