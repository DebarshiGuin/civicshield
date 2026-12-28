import { timingSafeEqual } from "node:crypto";
import { fail, guard, ok } from "@/lib/server/http";
import { sweepMedia } from "@/lib/server/media";

export function GET(req: Request) {
  return guard("mediaSweep", async () => {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 32) return fail("UNAVAILABLE", "Media maintenance is not configured.");
    const expected = Buffer.from("Bearer " + secret);
    const received = Buffer.from(req.headers.get("authorization") ?? "");
    if (expected.length !== received.length || !timingSafeEqual(expected, received))
      return fail("UNAUTHENTICATED", "Invalid job authorization.");
    return ok({ removed: await sweepMedia(null, null) });
  });
}
