import { Profile, ProfilePatch } from "@/lib/contracts";
import { actor } from "@/lib/server/session";
import { rpc } from "@/lib/server/db";
import { guard, ok, json, fail, requireOrigin } from "@/lib/server/http";

async function profile(request: Request) {
  return guard("profile",async()=>{
    if(new URL(request.url).search) return fail("BAD_REQUEST","Profile does not take an identifier");
    if (request.method==="PATCH") requireOrigin(request);
    const user=await actor();
    if(request.headers.has("X-Civic-Actor") && request.headers.get("X-Civic-Actor")!==user.id)
      return fail("FORBIDDEN","Account changed. Reload before continuing.");
    const changes=request.method==="PATCH" ? ProfilePatch.safeParse(await json(request)) : null;
    if (changes && !changes.success) return fail("BAD_REQUEST","Invalid profile fields");
    return ok(Profile.parse(await rpc("civic_profile",{subject_id:user.id,changes:changes?.data ?? null})));
  });
}
export function GET(req:Request){ return profile(req); }
export function PATCH(request: Request){ return profile(request); }
