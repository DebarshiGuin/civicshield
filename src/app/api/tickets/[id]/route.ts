import { Id, TicketDetail } from "@/lib/contracts";
import { requestActor } from "@/lib/server/session";
import { fail, guard, ok } from "@/lib/server/http";
import { rpc } from "@/lib/server/db";

export function GET(req: Request, ctx: RouteContext<"/api/tickets/[id]">) {
  return guard("ticketsDetail",async () => {
    const user = await requestActor(req);
    const id = Id.safeParse((await ctx.params).id);
    if (!id.success) return fail("BAD_REQUEST", "Invalid ticket ID");
    const detail=TicketDetail.parse(await rpc("civic_tickets", { subject_id: user.id, target: id.data },req.signal));
    // Only the verifier needs to compare the uploader with their own identity.
    if(user.role!=="verifier") for(const proof of detail.proofs) delete proof.uploader_id;
    if(user.role!=="citizen"){
      delete detail.report.citizen_id;
      for(const row of [...detail.complaints,...detail.reopen_requests]) delete row.citizen_id;
    }
    return ok(detail);
  });
}
