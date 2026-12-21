import { actor } from "@/lib/server/session";
import { guard,fail,requireOrigin } from "@/lib/server/http";
export function POST(req:Request){return guard(async()=>{requireOrigin(req);const user=await actor();if(!["citizen","staff"].includes(user.role))return fail("FORBIDDEN","Role cannot upload");return fail("NOT_IMPLEMENTED","Upload reserved for Stage B");});}
