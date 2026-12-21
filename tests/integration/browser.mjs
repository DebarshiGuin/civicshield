// Local only. Use the built app and the same disposable stack as backend.mjs.
// No Playwright traces, failure screenshots or request logging with credentials.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const local = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):54321\/?$/.test(local.API_URL) && local.SERVICE_ROLE_KEY);
const origin = "http://127.0.0.1:3123";
const secret = randomUUID();
const env = { ...process.env, APP_ORIGIN: origin, DEMO_ENABLED: "true", SESSION_SECRET: randomUUID(),
  DEMO_ACCESS_SECRET: secret, SUPABASE_URL: local.API_URL, SUPABASE_SECRET_KEY: local.SERVICE_ROLE_KEY };
const photo = { name: "synthetic.png", mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") };
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
let server;
let pageError = false;
async function stop() {
  if (server && server.exitCode === null && server.kill()) await once(server, "exit");
}
async function start() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3123"],
    { env, stdio: "inherit" });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Server stopped");
    if (await fetch(origin + "/api/health").then(r => r.ok).catch(() => false)) return;
    await wait(200);
  }
  throw Error("Server startup timed out");
}
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
async function submit(page, control, path) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && r.url() === origin + "/api/" + path),
    control.click(),
  ]);
  assert.ok(response.ok(), "Unexpected status " + response.status());
  assert.equal(response.headers()["cache-control"], "no-store");
  return (await response.json()).data;
}
async function login(handle, mobile = false) {
  console.log("Checking " + handle + " workspace");
  const page = await browser.newPage({ baseURL: origin,
    ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {}) });
  page.setDefaultTimeout(15000);
  page.on("pageerror", () => { pageError = true; });
  // Keep the map independent of the public tile service in CI. No API interception.
  await page.route("https://*.tile.openstreetmap.org/**", route => route.abort());
  await page.goto("/login");
  await expect(button(page, "Sign in")).toBeEnabled();
  await page.getByLabel("Handle", { exact: true }).fill(handle);
  await page.getByLabel("Access secret").fill(secret);
  const actor = await submit(page, button(page, "Sign in"), "session");
  assert.equal(actor.handle, handle);
  await page.waitForURL(origin + "/" + (handle === "roads" ? "staff" : handle));
  const cookie = (await page.context().cookies()).find(c => c.name === "civicshield_session");
  assert.ok(cookie?.httpOnly && cookie.sameSite === "Strict");
  return page;
}
async function inspectPhoto(scope, name) {
  await button(scope, name).click();
  const image = scope.getByRole("img", { name, exact: true });
  await image.waitFor();
  await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
}
async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
}
try {
  await start();
  const citizen = await login("citizen", true);
  await citizen.goto("/citizen/report");
  const description = "Synthetic Stage C road report " + randomUUID().slice(0, 8);
  await citizen.getByLabel("Description", { exact: true }).fill(description);
  await citizen.getByLabel("Hazard photo (required)").setInputFiles(photo);
  await fits(citizen);
  const report = await submit(citizen, button(citizen, "Submit report"), "reports");
  assert.ok(report.photo_id && report.status === "pending");
  const verifier = await login("verifier");
  const card = verifier.getByRole("article").filter({ hasText: description });
  await inspectPhoto(card, "View report photo");
  await card.getByLabel("Review reason (required)").fill("Synthetic evidence reviewed");
  const { ticket } = await submit(verifier, button(card, "Approve & route"), "reports/" + report.id + "/review");
  assert.equal(ticket.status, "assigned");
  assert.equal(ticket.department_id, "10000000-0000-4000-8000-000000000001");
  const path = "tickets/" + ticket.id;
  const selectTicket = page => page.getByRole("button").filter({
    hasText: ticket.id.slice(0, 8) + "…" + ticket.id.slice(-4),
  }).click();

  const roads = await login("roads");
  await selectTicket(roads);
  await fits(roads);
  for (const [label, expected] of [["Acknowledge", "acknowledged"], ["Start work", "in_progress"], ["Post update", "in_progress"]]) {
    console.log(label);
    await expect(button(roads, label)).toBeEnabled();
    await roads.getByLabel("Action note / field update").fill("Synthetic " + label);
    const refreshed = roads.waitForResponse(r => r.url() === origin + "/api/tickets" && r.request().method() === "GET");
    assert.equal((await submit(roads, button(roads, label), path + "/work")).status, expected);
    await refreshed;
  }
  await roads.getByLabel("After-repair photo (required)").setInputFiles(photo);
  await roads.getByLabel("Repair description").fill("Synthetic road repair");
  assert.equal((await submit(roads, button(roads, "Upload & submit proof"), path + "/proof")).status, "proof_pending");
  console.log("Reviewing proof");
  await verifier.reload();
  await selectTicket(verifier);
  await inspectPhoto(verifier, "View after-repair photo");
  await verifier.getByLabel("Independent proof review reason (required)").fill("Synthetic repair verified");
  assert.equal((await submit(verifier, button(verifier, "Accept proof & close"), path + "/proof-review")).status, "closed");

  console.log("Checking complaint and reopen");
  await citizen.goto("/citizen/" + path);
  await citizen.locator("#complaint-reason").fill("Synthetic complaint for supervisor");
  await submit(citizen, button(citizen, "Submit complaint"), path + "/complaints");
  await citizen.getByText("Logged complaints (1)").waitFor();
  await citizen.locator("#reopen-reason").fill("Synthetic recurrence");
  await submit(citizen, button(citizen, "Request reopen"), path + "/reopen");
  await verifier.reload();
  await selectTicket(verifier);
  await verifier.getByLabel("Reopen decision reason (required)").fill("Synthetic recurrence verified");
  assert.equal((await submit(verifier, button(verifier, "Approve reopen"), path + "/reopen-review")).status, "in_progress");
  const supervisor = await login("supervisor");
  await selectTicket(supervisor);
  await supervisor.getByText("Citizen complaints (1)").waitFor();
  const admin = await login("admin");
  const run = await submit(admin, button(admin, "Run escalation check (manual)"), "admin/scheduler");
  assert.ok(run.run_id && run.source === "manual");
  await admin.getByText("Manual run completed").waitFor();
  await Promise.all(browser.contexts().map(ctx => ctx.close()));
  await stop();
  await start();
  const fresh = await login("citizen", true);
  await fresh.goto("/citizen/" + path);
  await fresh.getByText(description, { exact: true }).waitFor();
  await fresh.getByText("Logged complaints (1)").waitFor();
  await inspectPhoto(fresh, "Load signed photo link");
  await fits(fresh);
  const history = (await (await fresh.request.get("/api/" + path)).json()).data;
  assert.equal(history.ticket.status, "in_progress");
  assert.equal(history.proofs[0].status, "approved");
  assert.equal(history.reopen_requests[0].status, "approved");
  assert.equal(pageError, false);
  console.log("Passed five-role Chromium workflow, mobile viewport, private images and persistence after server restart");
} finally {
  await browser.close();
  await stop();
}
