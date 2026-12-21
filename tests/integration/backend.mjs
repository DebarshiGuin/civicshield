// Only runs against the disposable, seeded local Supabase stack. No hosted keys.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { request } from "@playwright/test";

const local = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
assert.match(local.API_URL, /^http:\/\/(127\.0\.0\.1|localhost):54321\/?$/);
assert.ok(local.SERVICE_ROLE_KEY);
const origin = "http://127.0.0.1:3122";
const secret = randomUUID();
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3122"], {
  stdio: "inherit",
  env: { ...process.env, APP_ORIGIN: origin, DEMO_ENABLED: "true", SESSION_SECRET: randomUUID(),
    DEMO_ACCESS_SECRET: secret, SUPABASE_URL: local.API_URL, SUPABASE_SECRET_KEY: local.SERVICE_ROLE_KEY },
});
const clients = [];
let checks = 0;
async function client() {
  const ctx = await request.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
  clients.push(ctx);
  return async (path, status = 200, options = {}) => {
    const response = await ctx.fetch("/api/" + path, options);
    const body = await response.json();
    assert.equal(response.status(), status, `${path} expected ${status}, got ${response.status()} ${body.error?.message ?? ""}`);
    assert.equal(response.headers()["cache-control"], "no-store");
    if (status >= 400) assert.ok(body.error?.code);
    else assert.ok(body.data);
    checks++;
    return body.data;
  };
}
const post = data => ({ method: "POST", data });
async function login(handle) {
  const call = await client();
  const identity = await call("session", 200, post({ handle, secret }));
  assert.equal((await call("me")).id, identity.id);
  return call;
}

try {
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw Error("Server stopped");
    if (await fetch(origin + "/api/health").then(r => r.ok).catch(() => false)) break;
    await wait(200);
  }
  const guest = await client();
  await guest("me", 401);
  const citizen = await login("citizen");
  const other = await login("citizen2");
  assert.equal((await citizen("reports")).length, 1);
  assert.deepEqual(await other("reports"), []);
  assert.deepEqual(await other("tickets"), []);
  await citizen("session", 200, { method: "DELETE" });
  await citizen("me", 401);
  console.log(`Passed ${checks} HTTP checks against Next.js and local Supabase`);
} finally {
  await Promise.all(clients.map(ctx => ctx.dispose()));
  if (app.exitCode === null && app.kill()) await once(app, "exit");
}
