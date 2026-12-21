import "server-only";

function unavailable(): never {
  throw new Error("Demo configuration unavailable");
}

function endpoint(value: string, hosted: boolean) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return unavailable();
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.origin !== value || (hosted && local) ||
      (url.protocol !== "https:" && !(local && url.protocol === "http:"))) unavailable();
  return { url, local };
}

export function config() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, SESSION_SECRET, DEMO_ACCESS_SECRET,
    APP_ORIGIN, DEMO_ENABLED, VERCEL, VERCEL_ENV } = process.env;
  const hosted = !!(VERCEL || VERCEL_ENV);
  if (DEMO_ENABLED !== "true" || (hosted && VERCEL_ENV !== "production") ||
      !SUPABASE_URL || !SUPABASE_SECRET_KEY || !APP_ORIGIN ||
      !SESSION_SECRET || SESSION_SECRET.trim().length < 32 ||
      !DEMO_ACCESS_SECRET || DEMO_ACCESS_SECRET.trim().length < 32 || DEMO_ACCESS_SECRET.length > 256 ||
      new Set([SUPABASE_SECRET_KEY, SESSION_SECRET, DEMO_ACCESS_SECRET]).size !== 3) unavailable();

  const origin = endpoint(APP_ORIGIN, hosted);
  const db = endpoint(SUPABASE_URL.replace(/\/$/, ""), hosted);
  if (!db.local && (!/^[a-z0-9]+\.supabase\.co$/.test(db.url.hostname) || db.url.port)) unavailable();
  // Hosted deployments use a dedicated Supabase secret key. Local CLI also issues legacy JWTs.
  if (hosted && !/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(SUPABASE_SECRET_KEY)) unavailable();

  return { url: db.url.origin, key: SUPABASE_SECRET_KEY, sessionSecret: SESSION_SECRET,
    accessSecret: DEMO_ACCESS_SECRET, origin: APP_ORIGIN, secure: origin.url.protocol === "https:" };
}
