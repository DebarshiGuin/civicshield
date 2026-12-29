import { requestActor } from "@/lib/server/session";
import { guard, ok, requireOrigin } from "@/lib/server/http";
import { upload } from "@/lib/server/media";

export function POST(req: Request) {
  return guard("media",async () => {
    requireOrigin(req);
    const user = await requestActor(req);
    return ok(await upload(req, user));
  });
}
