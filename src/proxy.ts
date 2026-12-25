import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { config as settings } from "@/lib/server/config";
import { ApiError } from "@/lib/server/http";
import { actor, cookieName, cookieOptions } from "@/lib/server/session";
import { matchesRole, safeNext } from "@/lib/contracts/destination";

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
  // Check before rendering, including client navigations that reuse a cached layout.
  try {
    const user = await actor(client);
    const workspace = path.split("/").slice(0,3).join("/").replace(/\/$/, "");
    if (!matchesRole(user.role,workspace))
      return new NextResponse(null,{status:404,headers});
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAUTHENTICATED") return login();
    const denied = error instanceof ApiError && error.code === "FORBIDDEN";
    return new NextResponse(null,{status:denied ? 404 : 503,headers});
  }
  response.headers.set("Cache-Control", headers["Cache-Control"]);
  return response;
}
export const config = {
  matcher: ["/citizen/:path*", "/authority/:path*", "/admin/:path*", "/staff/:path*", "/verifier/:path*", "/supervisor/:path*"],
};
