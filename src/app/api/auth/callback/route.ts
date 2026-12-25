import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { actor, authClient, cookieOptions } from "@/lib/server/session";
import { matchesRole, safeNext } from "@/lib/contracts/destination";
import { config } from "@/lib/server/config";
import { fail, guard } from "@/lib/server/http";

export function GET(request: Request) {
  return guard(async () => {
    const c = config();
    const url = new URL(request.url);
    const jar = await cookies();
    const [flow, next, extra] = (jar.get("cs-flow")?.value ?? "").split(":");
    const params = url.searchParams;
    if (url.origin !== c.origin || extra !== undefined || !safeNext(next) || !flow ||
        params.getAll("flow").length !== 1 || flow !== params.get("flow"))
      return fail("BAD_REQUEST","Invalid or expired sign-in");
    jar.set("cs-flow", "", { ...cookieOptions(), maxAge: 0 });
    const redirect = (path: string) => NextResponse.redirect(c.origin + path, {
      status: 303, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
    const code = params.get("code");
    if (params.get("error") === "access_denied")
      return redirect("/login?error=cancelled&next=" + encodeURIComponent(next));
    if (params.has("error") || !code || params.size !== 2 || code.length > 2048)
      return redirect("/login?error=oauth");
    const client = await authClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) return redirect("/login?error=oauth");
    const user = await actor(client);
    const home = user.role === "citizen" ? "/citizen" : "/authority/" + user.role;
    return redirect(next !== "/" && matchesRole(user.role, next) ? next : home);
  });
}
