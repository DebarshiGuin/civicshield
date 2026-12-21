import "server-only";
import { actor } from "./session";
import { guard,fail,requireOrigin } from "./http";
import { allowed,type Permission } from "@/lib/contracts/permissions";
export function pending(action:Permission) {
  return (req:Request)=>guard(async()=>{
    requireOrigin(req);
    const user=await actor();
    if(!allowed(user.role,action))return fail("FORBIDDEN","Role cannot perform this action");
    return fail("NOT_IMPLEMENTED","Workflow is reserved for Stage B");
  });
}
