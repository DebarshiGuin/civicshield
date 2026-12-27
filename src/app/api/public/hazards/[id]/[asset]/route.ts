import { z } from "zod";
import { Id, Redactions } from "@/lib/contracts";
import { guard, fail } from "@/lib/server/http";
import { rpc } from "@/lib/server/db";
import { renderPhoto } from "@/lib/server/media";
import { publicLimit } from "@/lib/server/pages";

export function GET(req:Request,{params}:{params:Promise<{id:string;asset:string}>}){
  return guard("publicPhoto",async()=>{
    const limited=await publicLimit(req,"photo");
    if(limited) return limited;
    const {id,asset}=await params;
    if(!Id.safeParse(id).success || !["photo","repair"].includes(asset)) return fail("BAD_REQUEST","Invalid reference");
    const approval=()=>rpc("civic_publication",{hid:id,asset});
    const data=await approval();
    if(!data) return fail("NOT_FOUND","Publication unavailable");
    const {key,masks}=z.strictObject({key:z.string(),masks:Redactions}).parse(data);
    const response=await renderPhoto(key,masks,req.signal);
    return JSON.stringify(await approval())===JSON.stringify(data)?response:fail("NOT_FOUND","Publication unavailable");
  });
}
