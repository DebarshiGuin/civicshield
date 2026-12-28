import { actor } from "@/lib/server/session";
import { guard, fail, ok, requireOrigin } from "@/lib/server/http";
import { upload } from "@/lib/server/media";

export function POST(req: Request) {
  return guard("media",async () => {
    requireOrigin(req);
    const user = await actor();
    if (req.headers.has("X-Civic-Actor") && req.headers.get("X-Civic-Actor") !== user.id)
      return fail("FORBIDDEN", "Account changed. Reload before continuing.");
    return ok(await upload(req, user));
  });
}
