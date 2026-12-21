import { mutation } from "@/lib/server/workflow";
import { actor } from "@/lib/server/session";
import { listReports } from "@/lib/server/db";
import { guard,ok } from "@/lib/server/http";
export function GET(){return guard(async()=>ok(await listReports(await actor())));}
export const POST = mutation("reportCreate");
