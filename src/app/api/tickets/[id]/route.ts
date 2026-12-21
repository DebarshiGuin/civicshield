import { actor } from "@/lib/server/session";
import { guard,fail } from "@/lib/server/http";
export function GET(){return guard(async()=>{await actor();return fail("NOT_IMPLEMENTED","Detail reserved for Stage B");});}
