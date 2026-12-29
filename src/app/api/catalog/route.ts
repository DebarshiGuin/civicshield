import { requestActor } from "@/lib/server/session";
import { getCatalog } from "@/lib/server/db";
import { guard,ok } from "@/lib/server/http";
export function GET(req: Request){return guard("catalog",async()=>ok(await getCatalog(await requestActor(req))));}
