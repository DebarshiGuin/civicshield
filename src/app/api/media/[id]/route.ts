import { Id, MediaLink } from "@/lib/contracts";
import { requestActor } from "@/lib/server/session";
import { fail, guard, ok } from "@/lib/server/http";
import { signedLink } from "@/lib/server/media";

export function GET(req: Request, ctx: RouteContext<"/api/media/[id]">) {
  return guard("mediaDetail",async () => {
    const user = await requestActor(req);
    const id = Id.safeParse((await ctx.params).id);
    if (!id.success) return fail("BAD_REQUEST", "Invalid media ID");
    return ok(MediaLink.parse(await signedLink(user, id.data)));
  });
}
