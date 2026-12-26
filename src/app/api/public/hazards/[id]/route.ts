import { Id, PublicDetail } from "@/lib/contracts";
import { guard, ok, fail } from "@/lib/server/http";
import { rpc } from "@/lib/server/db";
import { publicLimit } from "@/lib/server/pages";

export function GET(req:Request,{params}:{params:Promise<{id:string}>}){
  return guard("publicDetail",async()=>{
    const limited=await publicLimit(req,"hazards");
    if(limited) return limited;
    const {id}=await params;
    if(!Id.safeParse(id).success) return fail("BAD_REQUEST","Invalid reference");
    const data=await rpc("civic_publication",{hid:id,asset:"detail"});
    return data ? ok(PublicDetail.parse(data)) : fail("NOT_FOUND","Publication unavailable");
  });
}
