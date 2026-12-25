import { guard, ok, requireOrigin } from "@/lib/server/http";
import { clearSession } from "@/lib/server/session";

export function DELETE(req: Request) {
  return guard("session",async () => {
    requireOrigin(req);
    await clearSession();
    return ok({ signedOut: true });
  });
}
