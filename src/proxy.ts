import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { config as settings } from "@/lib/server/config";
import { cookieName, cookieOptions } from "@/lib/server/session";
import { safeNext } from "@/lib/server/destination";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const headers = { "Cache-Control": "private, no-store" };
  const legacy = /^\/(verifier|staff|supervisor|admin)(?:\/|$)/.exec(path);
  if (legacy) return NextResponse.redirect(new URL("/authority/" + legacy[1], request.url), {headers});
  const next = safeNext(path) ? path : "/citizen";
  const login = () => NextResponse.redirect(new URL("/login?next=" + encodeURIComponent(next), request.url), { headers });
  if (!request.cookies.getAll().some(c => c.name === cookieName || c.name.startsWith(cookieName + "."))) return login();
  const c = settings();
  let response = NextResponse.next({request});
  const client = createServerClient(c.url, c.publishable, {
    cookieOptions: {name: cookieName, ...cookieOptions()},
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const {name,value} of values) request.cookies.set(name,value);
        response = NextResponse.next({request});
        for (const {name,value,options} of values)
          response.cookies.set(name,value,{...options,...cookieOptions()});
      },
    },
  });
  const { data } = await client.auth.getClaims();
  if (!data?.claims.session_id) return login();
  response.headers.set("Cache-Control", headers["Cache-Control"]);
  return response;
}
export const config = {
  matcher: ["/citizen/:path*", "/authority/:path*", "/admin/:path*", "/staff/:path*", "/verifier/:path*", "/supervisor/:path*"],
};
