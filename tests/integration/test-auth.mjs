// Disposable local stack only. No test endpoint, handcrafted token or saved credentials.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

export const local = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
assert.match(local.API_URL, /^http:\/\/(127\.0\.0\.1|localhost):54321\/?$/);
assert.ok(local.SERVICE_ROLE_KEY && local.ANON_KEY);
export const database = createClient(local.API_URL,local.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
export function sql(input) {
  return execFileSync("docker",["exec","-i","supabase_db_civicshield","psql","-X","-U","postgres","-d","postgres",
    "-v","ON_ERROR_STOP=1","-Atq"], {input,encoding:"utf8"}).trim();
}
const handles = ["citizen","citizen2","roads","drainage","verifier","supervisor","admin","newcomer"];
export async function prepare() {
  for (const handle of handles) {
    const {data,error} = await database.auth.admin.createUser({email:handle+"@example.com",email_confirm:true,
      user_metadata:{role:"admin",department_id:randomUUID()}});
    assert.equal(error,null);
    const uid = data.user.id;
    assert.match(uid,/^[0-9a-f-]{36}$/);
    // Only the external provider facts are fixtures. Auth signs and revokes real sessions.
    sql(`begin;
      update auth.users set raw_app_meta_data='{"provider":"google","providers":["google","email"]}' where id='${uid}';
      insert into auth.identities(user_id,provider_id,identity_data,provider,created_at,updated_at)
        values('${uid}','${uid}','{"sub":"${uid}","email":"${handle}@example.com"}','google',now(),now());
      update public.demo_identities set auth_user_id='${uid}',active=true where handle='${handle}';
      commit;`);
  }
}

export async function session(handle) {
  assert.ok(handles.includes(handle));
  const email = handle+"@example.com";
  const uid = sql(`select id from auth.users where email='${email}';`);
  assert.match(uid,/^[0-9a-f-]{36}$/);
  const password = randomUUID();
  const updated = await database.auth.admin.updateUserById(uid,{password});
  assert.equal(updated.error,null);
  const cookies = [];
  const client = createServerClient(local.API_URL, local.ANON_KEY, {
    cookieOptions:{name:"cs-auth"},
    cookies:{getAll:()=>[],setAll:values=>cookies.push(...values)},
  });
  const {data,error} = await client.auth.signInWithPassword({email,password});
  assert.equal(error,null);
  assert.ok(cookies.some(c=>c.name.startsWith("cs-auth")));
  return {
    uid,
    async refresh() {
      // Rotate a genuine local refresh token. Never serialize credentials to disk.
      cookies.length = 0;
      const refreshed = await client.auth.refreshSession({refresh_token:data.session.refresh_token});
      assert.equal(refreshed.error, null);
      assert.equal(refreshed.data.user?.id, uid);
      assert.ok(cookies.some(c => c.name.startsWith("cs-auth") && c.value));
    },
    get state() { return {cookies:cookies.filter(c=>c.value).map(({name,value})=>({
      name,value,domain:"localhost",path:"/",expires:-1,httpOnly:true,secure:false,sameSite:"Lax",
    })),origins:[]}; },
    simulateGoogle() {
      sql(`update auth.mfa_amr_claims set authentication_method='oauth' where authentication_method='password'
           and session_id in (select id from auth.sessions where user_id='${uid}');`);
    },
  };
}
