import { z } from "zod";
import { Id, Redactions } from "@/lib/contracts";
import { guard, fail, requireOrigin, json } from "@/lib/server/http";
import { requestActor } from "@/lib/server/session";
import { rpc } from "@/lib/server/db";
import { renderPhoto } from "@/lib/server/media";
import { publicLimit } from "@/lib/server/pages";

export function POST(req:Request){
  return guard("reviewPreview",async()=>{
    requireOrigin(req);
    const user=await requestActor(req);
    if(user.role!=="verifier") return fail("FORBIDDEN","Review permission required");
    const limited=await publicLimit(req,"preview",user.id);
    if(limited) return limited;
    const input=z.strictObject({id:Id,masks:Redactions}).safeParse(await json(req));
    if(!input.success) return fail("BAD_REQUEST","Invalid preview");
    const path=await rpc("civic_media_key",{subject_id:user.id,media_id:input.data.id});
    return renderPhoto(z.string().parse(path),input.data.masks,req.signal);
  });
}
