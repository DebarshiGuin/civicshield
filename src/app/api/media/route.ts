import { actor } from "@/lib/server/session";
import { guard, ok, requireOrigin } from "@/lib/server/http";
import { upload } from "@/lib/server/media";

export function POST(req: Request) {
  return guard("media",async () => {
    requireOrigin(req);
    return ok(await upload(req, await actor()));
  });
}
