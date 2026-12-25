import "server-only";

function unavailable(): never {
  throw new Error("Configuration unavailable");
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
  const { SUPABASE_URL, SUPABASE_SECRET_KEY: key, SUPABASE_PUBLISHABLE_KEY: publishable,
    APP_ORIGIN, VERCEL, VERCEL_ENV, PUBLIC_API_SECRET: secret } = process.env;
  const hosted = !!(VERCEL || VERCEL_ENV);
  if ((hosted && VERCEL_ENV !== "production") || !APP_ORIGIN || !SUPABASE_URL ||
      !key || !publishable || key === publishable || !secret || !/^[a-f0-9]{64}$/i.test(secret)) unavailable();
  const origin = endpoint(APP_ORIGIN, hosted);
  const db = endpoint(SUPABASE_URL.replace(/\/$/, ""), hosted);
  if (!db.local && (!/^[a-z0-9]+\.supabase\.co$/.test(db.url.hostname) || db.url.port ||
    !/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(key) || !publishable.startsWith("sb_publishable_"))) unavailable();
  return { url: db.url.origin, key, publishable, secret, origin: APP_ORIGIN,
    secure: origin.url.protocol === "https:", hosted };
}
