import { Profile, ProfileInput } from "@/lib/contracts";
import { actor } from "@/lib/server/session";
import { rpc } from "@/lib/server/db";
import { guard, ok, json, fail, requireOrigin } from "@/lib/server/http";

async function profile(request?: Request) {
  return guard("profile",async()=>{
    if (request) requireOrigin(request);
    const user=await actor();
    const changes=request ? ProfileInput.safeParse(await json(request)) : null;
    if (changes && !changes.success) return fail("BAD_REQUEST","Invalid profile fields");
    return ok(Profile.parse(await rpc("civic_profile",{subject_id:user.id,changes:changes?.data ?? null})));
  });
}
export function GET(){ return profile(); }
export function PATCH(request: Request){ return profile(request); }
