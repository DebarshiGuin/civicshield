// Only runs against the disposable, seeded local Supabase stack. No hosted keys.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { checkCron } from "./cron.mjs";
import { createClient } from "@supabase/supabase-js";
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
  await guest("session", 403, { ...post({}), headers: { origin: "https://unrelated.invalid" } });
  await guest("session", 413, post({ handle: "citizen", secret: "x".repeat(17000) }));
  const citizen = await login("citizen");
  const other = await login("citizen2");
  assert.equal((await citizen("reports")).length, 1);
  assert.deepEqual(await other("reports"), []);
  assert.deepEqual(await other("tickets"), []);
  const verifier = await login("verifier");
  const staff = await login("roads");
  const drainage = await login("drainage");
  const supervisor = await login("supervisor");
  const admin = await login("admin");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  function file(ticket = "", bytes = png, mimeType = "image/png") {
    return { method: "POST", multipart: { purpose: ticket ? "proof" : "report",
      ticket_id: ticket, file: { name: "example.png", mimeType, buffer: bytes } } };
  }
  const reason = (extra = {}) => ({ request_id: randomUUID(), reason: "Synthetic decision", ...extra });
  const review = (decision, extra = {}) => reason({ decision, ...extra });
  const details = id => "tickets/" + id;
  const reportReview = id => "reports/" + id + "/review";
  const seed = (await citizen("tickets"))[0];
  await guest("media", 401, file());
  await guest(details(seed.id), 401);
  await other(details(seed.id), 404);
  await citizen("reports", 403, { ...post({}), headers: { origin: "https://unrelated.invalid" } });
  await citizen("reports", 400, post({ citizen_id: randomUUID() }));
  await citizen("tickets/invalid", 400);
  await verifier("admin/departments", 403, post({ name: "Synthetic", active: true }));
  await citizen("media", 415, file("", png, "image/jpeg"));
  await citizen("media", 415, file("", Buffer.from("not a photo")));
  await citizen("media", 413, file("", Buffer.alloc(3145729)));
  await citizen("media", 403, file(seed.id));
  await staff("media", 409, file(seed.id));
  await drainage("media", 404, file(seed.id));
  const reportBody = photo_id => ({
    request_id: randomUUID(), photo_id, city: "durgapur", category: "pothole", ward: "demo-1",
    description: "Synthetic test pothole", location: { source: "manual", latitude: 23.52, longitude: 87.31, accuracy_m: null },
  });
  await citizen("reports", 404, post(reportBody(randomUUID())));
  const database = createClient(local.API_URL, local.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const orphan = await citizen("media", 200, file());
  const stale = await database.from("media").update({ created_at: "2020-01-01T00:00:00Z" })
    .eq("id", orphan.id).select("object_key").single();
  assert.equal(stale.error, null);
  const media = await citizen("media", 200, file());
  const removed = await database.from("media").select("id").eq("id", orphan.id);
  assert.equal(removed.error, null);
  assert.deepEqual(removed.data, []);
  assert.ok((await database.storage.from("civicshield-media").download(stale.data.object_key)).error);
  const input = reportBody(media.id);
  await citizen("reports", 400, post({ ...input, citizen_id: randomUUID() }));
  await citizen("reports", 400, post({ ...input, location: { ...input.location, source: "gps" } }));
  const mediaPath = "media/" + media.id;
  await citizen(mediaPath, 404);
  await other("reports", 404, post(input));
  const [report, retry] = await Promise.all([citizen("reports", 201, post(input)), citizen("reports", 201, post(input))]);
  assert.deepEqual(retry, report);
  assert.equal(report.status, "pending");
  assert.ok(!("request_id" in report));
  await citizen("reports", 409, post({ ...input, description: "Changed" }));
  await citizen("reports", 409, post(reportBody(media.id)));
  await guest(mediaPath, 401);
  await other(mediaPath, 404);
  await staff(mediaPath, 404);
  const link = await verifier(mediaPath);
  const expiry = Date.parse(link.expires_at) - Date.now();
  assert.ok(expiry > 0 && expiry <= 61000);
  async function checkPhoto(url) {
    const signed = new URL(url);
    assert.equal(signed.origin, new URL(local.API_URL).origin);
    const response = await fetch(signed);
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    signed.search = "";
    signed.pathname = signed.pathname.replace("/object/sign/", "/object/public/");
    assert.ok(!(await fetch(signed)).ok);
  }
  await checkPhoto(link.url);
  await citizen(reportReview(report.id), 403, post(review("approve")));
  await verifier(reportReview(report.id), 400, post(review("approve", { reason: " " })));
  const approve = review("approve");
  const [approved, repeated] = await Promise.all([verifier(reportReview(report.id), 200, post(approve)),
    verifier(reportReview(report.id), 200, post(approve))]);
  assert.deepEqual(repeated, approved);
  await verifier(reportReview(report.id), 409, post(review("reject")));
  const ticket = approved.ticket;
  const path = details(ticket.id);
  assert.equal(ticket.status, "assigned");
  assert.equal(ticket.department_id, seed.department_id);
  assert.equal(Date.parse(ticket.ack_due_at) - Date.parse(ticket.assigned_at), 24 * 3600000);
  assert.equal(Date.parse(ticket.resolve_due_at) - Date.parse(ticket.assigned_at), 168 * 3600000);
  await staff(mediaPath);
  await drainage(mediaPath, 404);
  await supervisor(path, 404);
  await other(path, 404);
  await drainage(path, 404);
  assert.equal((await citizen(path)).events.length, 2);
  const work = action => post({ action, description: "Synthetic road repair", request_id: randomUUID() });
  await drainage(path + "/work", 404, work("acknowledge"));
  await staff(path + "/work", 409, work("start"));
  await staff(path + "/work", 400, post({ action: "close", description: "Synthetic work", request_id: randomUUID() }));
  for (const action of ["acknowledge", "start", "update"]) {
    const request = work(action);
    const result = await staff(path + "/work", 200, request);
    assert.equal(result.status, action === "acknowledge" ? "acknowledged" : "in_progress");
    assert.deepEqual(await staff(path + "/work", 200, request), result);
  }
  const proofBody = photo_id => post({ photo_id, request_id: randomUUID(), description: "Synthetic repair" });
  await staff(path + "/proof", 404, proofBody(media.id));
  async function submitProof() {
    const after = await staff("media", 200, file(ticket.id));
    assert.equal((await staff(path + "/proof", 200, proofBody(after.id))).status, "proof_pending");
    await checkPhoto((await citizen("media/" + after.id)).url);
    await other("media/" + after.id, 404);
    return (await verifier(path)).proofs.find(p => p.status === "pending").id;
  }
  const first = await submitProof();
  const decide = (decision, proof_id) => post(review(decision, { proof_id }));
  await staff(path + "/proof-review", 403, decide("approve", first));
  assert.equal((await verifier(path + "/proof-review", 200, decide("reject", first))).status, "in_progress");
  const second = await submitProof();
  await verifier(path + "/proof-review", 409, decide("approve", first));
  const accept = decide("approve", second);
  assert.equal((await verifier(path + "/proof-review", 200, accept)).status, "closed");
  assert.equal((await verifier(path + "/proof-review", 200, accept)).status, "closed");
  await other(path + "/complaints", 404, post(reason()));
  await citizen(path + "/complaints", 200, post(reason()));
  assert.equal((await supervisor(path)).ticket.escalated, false);
  assert.ok((await supervisor("tickets")).some(t => t.id === ticket.id));
  const request = await citizen(path + "/reopen", 200, post(reason()));
  await citizen(path + "/reopen", 409, post(reason()));
  const reopen = (decision, reopen_id) => post(review(decision, { reopen_id }));
  await verifier(path + "/reopen-review", 200, reopen("reject", request.id));
  const fresh = await citizen(path + "/reopen", 200, post(reason()));
  await verifier(path + "/reopen-review", 409, reopen("approve", request.id));
  const reopened = await verifier(path + "/reopen-review", 200, reopen("approve", fresh.id));
  assert.equal(reopened.status, "in_progress");
  assert.equal(reopened.closed_at, null);
  assert.equal(reopened.acknowledged_at, reopened.assigned_at);
  const history = await citizen(path);
  assert.equal(history.events.filter(e => e.kind === "work_updated").length, 1);
  assert.equal(history.events.filter(e => e.kind === "proof_accepted").length, 1);
  assert.ok(history.events.every((e, i) => !i || Date.parse(history.events[i-1].created_at) <= Date.parse(e.created_at)));

  async function another(ward, decision) {
    const photo = await citizen("media", 200, file());
    const item = await citizen("reports", 201, post({ ...reportBody(photo.id), ward }));
    return verifier(reportReview(item.id), 200, post(review(decision)));
  }
  assert.equal((await another("demo-1", "reject")).ticket, null);
  const unassigned = (await another("unrouted", "approve")).ticket;
  assert.equal(unassigned.status, "unassigned");
  const { department_id } = await drainage("me");
  const assign = () => post(reason({ department_id, priority: "high" }));
  await supervisor(details(unassigned.id) + "/assign", 404, assign());
  await admin(details(unassigned.id) + "/assign", 200, assign());
  await admin(details(unassigned.id) + "/assign", 409, assign());
  await supervisor(path + "/assign", 404, assign());
  await staff("admin/scheduler", 403, post({}));
  await admin("admin/scheduler", 400, post({ source: "cron" }));
  const run = await admin("admin/scheduler", 200, post({}));
  assert.equal(run.source, "manual");
  assert.equal((await admin("admin/scheduler", 200, post({}))).escalations_created, 0);
  assert.equal((await supervisor(details(seed.id))).escalations.length, 2);
  const move = assign();
  const moved = await supervisor(details(seed.id) + "/assign", 200, move);
  assert.equal(moved.department_id, department_id);
  assert.equal(moved.escalated, false);
  assert.deepEqual(await supervisor(details(seed.id) + "/assign", 200, move), moved);
  await staff(details(seed.id), 404);
  await drainage(details(seed.id));
  const extra = await admin("admin/departments", 200, post({ name: "Fixture parks", active: true }));
  const rule = await admin("admin/rules", 200, post({ city: "durgapur", category: "pothole", ward: "inactive", department_id: extra.id }));
  await admin("admin/rules", 200, post(rule));
  await admin("admin/departments", 200, post({ ...extra, active: false }));
  assert.equal((await another("inactive", "approve")).ticket.status, "unassigned");
  await admin("admin/deadlines", 200, post({ priority: "medium", ack_hours: 10, resolve_hours: 20 }));
  assert.equal((await citizen(path)).ticket.ack_due_at, reopened.ack_due_at);
  assert.deepEqual((await citizen("catalog")).rules, []);
  assert.ok((await admin("catalog")).rules.some(r => r.id === rule.id));
  await checkCron();
  await citizen("session", 200, { method: "DELETE" });
  await citizen("me", 401);
  // The throttle counts all well-formed requests, even with a valid demo secret.
  for (let i = 0; i < 11; i++) await other("session", 200, post({ handle: "citizen2", secret }));
  await other("session", 429, post({ handle: "citizen2", secret }));
  console.log(`Passed ${checks} HTTP checks against Next.js and local Supabase`);
} finally {
  await Promise.all(clients.map(ctx => ctx.dispose()));
  if (app.exitCode === null && app.kill()) await once(app, "exit");
}
