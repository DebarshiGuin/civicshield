import { actor } from "@/lib/server/session";
import { guard,ok } from "@/lib/server/http";
export function GET(){return guard("me",async()=>ok(await actor()));}
