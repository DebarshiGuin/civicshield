import { Id, TicketDetail } from "@/lib/contracts";
import { actor } from "@/lib/server/session";
import { fail, guard, ok } from "@/lib/server/http";
import { rpc } from "@/lib/server/db";

export function GET(_req: Request, ctx: RouteContext<"/api/tickets/[id]">) {
  return guard("ticketsDetail",async () => {
    const user = await actor();
    const id = Id.safeParse((await ctx.params).id);
    if (!id.success) return fail("BAD_REQUEST", "Invalid ticket ID");
    const detail=TicketDetail.parse(await rpc("civic_tickets", { subject_id: user.id, target: id.data }));
    if(user.role!=="citizen"){
      delete detail.report.citizen_id;
      for(const row of [...detail.complaints,...detail.reopen_requests]) delete row.citizen_id;
    }
    return ok(detail);
  });
}
