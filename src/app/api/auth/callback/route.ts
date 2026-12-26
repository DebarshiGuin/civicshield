import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { rpc } from "@/lib/server/db";
import { Profile } from "@/lib/contracts";
import { actor, authClient, cookieOptions } from "@/lib/server/session";
import { loginDestination, safeNext } from "@/lib/contracts/destination";
import { config } from "@/lib/server/config";
import { fail, guard } from "@/lib/server/http";

export async function GET(request: Request) {
  const result = await guard("callback",async () => {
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
    const preferences=Profile.safeParse(await rpc("civic_profile",{subject_id:user.id,changes:null}).catch(()=>null));
    if(preferences.success && preferences.data.configured){
      // One-use, non-sensitive display defaults. No profile or identity in this cookie.
      jar.set("cs-display",preferences.data.appearance+"-"+preferences.data.city,
        {...cookieOptions(),httpOnly:false,maxAge:60});
    }
    return redirect(loginDestination(user.role,next));
  });
  if (result.status >= 400) {
    const login = NextResponse.redirect(new URL("/login?error=oauth",request.url), {
      status:303, headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"},
    });
    const ref = result.headers.get("X-Request-Id");
    if (ref) login.headers.set("X-Request-Id",ref);
    return login;
  }
  return result;
}
