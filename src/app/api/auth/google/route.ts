import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authClient, cookieOptions } from "@/lib/server/session";
import { config } from "@/lib/server/config";
import { safeNext } from "@/lib/contracts/destination";
import { fail, guard } from "@/lib/server/http";

export function GET(request: Request) {
  return guard(async () => {
    const c = config();
    const url = new URL(request.url);
    if (url.origin !== c.origin || request.headers.get("sec-fetch-site") === "cross-site" ||
        (request.headers.has("origin") && request.headers.get("origin") !== c.origin))
      return fail("FORBIDDEN","Origin rejected");
    const next = url.searchParams.get("next") ?? "/";
    if (url.searchParams.size > 1 || (url.searchParams.size && !url.searchParams.has("next")) || !safeNext(next))
      return fail("BAD_REQUEST","Invalid return path");
    // Supabase handles Google's provider state. Bind this redirect to the initiating browser too.
    const flow = randomUUID();
    const client = await authClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: c.origin + "/api/auth/callback?flow=" + flow, skipBrowserRedirect: true },
    });
    if (error || !data.url || new URL(data.url).origin !== c.url) return fail("UNAVAILABLE","Sign-in unavailable");
    (await cookies()).set("cs-flow", flow + ":" + next, { ...cookieOptions(), maxAge: 600 });
    return NextResponse.redirect(data.url, { status: 303, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  });
}
