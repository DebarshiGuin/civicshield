import "server-only";
export function config() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, SESSION_SECRET, DEMO_ACCESS_SECRET, APP_ORIGIN, DEMO_ENABLED } = process.env;
  if (DEMO_ENABLED !== "true" || !SUPABASE_URL || !SUPABASE_SECRET_KEY || !SESSION_SECRET || SESSION_SECRET.length<32 || !DEMO_ACCESS_SECRET || DEMO_ACCESS_SECRET.length<32 || SESSION_SECRET===DEMO_ACCESS_SECRET || !APP_ORIGIN) throw new Error("Demo configuration unavailable");
  const origin = new URL(APP_ORIGIN);
  if (origin.origin!==APP_ORIGIN || (origin.protocol!=="https:" && !["localhost","127.0.0.1"].includes(origin.hostname))) throw new Error("Invalid origin");
  return {url:SUPABASE_URL,key:SUPABASE_SECRET_KEY,sessionSecret:SESSION_SECRET,accessSecret:DEMO_ACCESS_SECRET,origin:APP_ORIGIN,secure:origin.protocol==="https:"};
}
