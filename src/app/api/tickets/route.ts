import { actor } from "@/lib/server/session";
import { listTickets } from "@/lib/server/db";
import { guard,ok } from "@/lib/server/http";
export function GET(){return guard(async()=>ok(await listTickets(await actor())));}
