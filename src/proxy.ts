import { upstream } from "@/lib/server/transport";
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { config as settings } from "@/lib/server/config";
import { ApiError, diagnostic } from "@/lib/server/http";
import { actor, cookieName, cookieOptions } from "@/lib/server/session";
import { matchesRole, safeNext } from "@/lib/contracts/destination";

function errorPage(status: 404 | 503) {
  const title = status === 404 ? "Page not found" : "Service temporarily unavailable";
  const message = status === 404 ? "This page is unavailable for this account." : "Please try again in a few minutes.";
  return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} – CivicShield</title>
    <style>body{font:1rem/1.6 system-ui;margin:8vh auto;padding:1rem;max-width:36rem;color-scheme:light dark}</style>
    <main><h1>${title}</h1><p>${message}</p>
    <a href="/">Public map</a> · <a href="/login">Sign in</a></main></html>`,
    {status,headers:{"Cache-Control":"private, no-store","Content-Type":"text/html; charset=utf-8"}});
}

export async function proxy(request: NextRequest) {
  try { return await protect(request); }
  catch (error) {
    const response = errorPage(503);
    response.headers.set("X-Request-Id",diagnostic("protectedPage",error));
    return response;
  }
}

async function protect(request: NextRequest) {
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
    global: {fetch:upstream()},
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
      return errorPage(404);
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAUTHENTICATED") return login();
    const denied = error instanceof ApiError && error.code === "FORBIDDEN";
    if (denied) return errorPage(404);
    throw error;
  }
  response.headers.set("Cache-Control", headers["Cache-Control"]);
  return response;
}
export const config = {
  matcher: ["/citizen/:path*", "/authority/:path*", "/admin/:path*", "/staff/:path*", "/verifier/:path*", "/supervisor/:path*"],
};
