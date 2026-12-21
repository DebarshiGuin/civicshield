import { Login } from "@/lib/contracts";
import { config } from "@/lib/server/config";
import { findIdentity, rpc } from "@/lib/server/db";
import { guard,ok,fail,requireOrigin,json } from "@/lib/server/http";
import { setSession,clearSession } from "@/lib/server/session";
import { equal } from "@/lib/server/token";
export function POST(req:Request){return guard(async()=>{
  requireOrigin(req);
  const input=Login.safeParse(await json(req));
  if(!input.success)return fail("BAD_REQUEST","Invalid credentials format");
  if (await rpc("civic_login_allowed", { login_handle: input.data.handle }) !== true) {
    return Response.json({ error: { code: "UNAVAILABLE", message: "Too many sign-in attempts. Retry in a minute." } },
      { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  }
  if(!equal(input.data.secret,config().accessSecret))return fail("UNAUTHENTICATED","Invalid credentials");
  const identity=await findIdentity(input.data.handle,"handle");
  if(!identity)return fail("UNAUTHENTICATED","Invalid credentials");
  await setSession(identity.id);
  return ok(identity);
});}
export function DELETE(req:Request){return guard(async()=>{requireOrigin(req);await clearSession();return ok({signedOut:true});});}
