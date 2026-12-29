import { upstream } from "@/lib/server/transport";
import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { Identity } from "@/lib/contracts";
import { config } from "./config";
import { rpc } from "./db";
import { ApiError } from "./http";

export const cookieName = "cs-auth";
export function cookieOptions() {
  return { path: "/", httpOnly: true, secure: config().secure, sameSite: "lax" as const };
}

export async function authClient(writable = true) {
  const jar = await cookies();
  const c = config();
  return createServerClient(c.url, c.publishable, {
    global: {fetch:upstream()},
    cookieOptions: { name: cookieName, ...cookieOptions() },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        // Proxy propagates refreshed cookies before Server Component rendering.
        if (writable) for (const { name, value, options } of values)
          jar.set(name, value, { ...options, ...cookieOptions() });
      },
    },
  });
}

export async function actor(client?: Awaited<ReturnType<typeof authClient>>) {
  const auth = client ?? await authClient();
  const { data, error } = await auth.auth.getClaims();
  if (error && error.status && error.status >= 500) throw new ApiError("UNAVAILABLE","Authentication unavailable");
  if (!data?.claims.sub || !data.claims.session_id || error)
    throw new ApiError("UNAUTHENTICATED", "Sign in required");
  // Auth session, Google binding and current application status are checked in Postgres.
  return Identity.parse(await rpc("civic_identity", {
    auth_id: data.claims.sub, session_uuid: data.claims.session_id,
  }));
}

export async function clearSession() {
  const jar = await cookies();
  const client = await authClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  for (const {name} of jar.getAll()) {
    if (name === "civicshield_session" || name === "cs-flow" || name.startsWith(cookieName))
      jar.set(name, "", { ...cookieOptions(), maxAge: 0 });
  }
  if (error && error.name !== "AuthSessionMissingError")
    throw new ApiError("UNAVAILABLE","Remote sign-out unavailable");
}

// A stale tab must never continue its work under a different session.
// Clients without this optional precondition still require full authentication.
export async function requestActor(request: Request) {
  const user = await actor();
  const expected = request.headers.get("X-Civic-Actor");
  if (expected !== null && expected !== user.id)
    throw new ApiError("FORBIDDEN", "Account changed. Reload before continuing.");
  return user;
}
