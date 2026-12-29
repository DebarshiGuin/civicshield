// Local only. Use the built app and the same disposable stack as backend.mjs.
// No Playwright traces, failure screenshots or request logging with credentials.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { local, session } from "./test-auth.mjs";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const origin = "http://localhost:3123";
const env = { ...process.env, APP_ORIGIN: origin, PUBLIC_API_SECRET: randomBytes(32).toString("hex"),
  SUPABASE_PUBLISHABLE_KEY: local.ANON_KEY, SUPABASE_URL: local.API_URL, SUPABASE_SECRET_KEY: local.SERVICE_ROLE_KEY };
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
  const auth = await session(handle);
  auth.simulateGoogle();
  const page = await browser.newPage({ baseURL: origin, storageState: auth.state,
    ...(mobile ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } : {}) });
  page.setDefaultTimeout(15000);
  page.on("pageerror", () => { pageError = true; });
  page.on("console", msg => {
    if (/hydration|Minified React error/i.test(msg.text())) pageError = true;
  });
  // Keep the map independent of the public tile service in CI. No API interception.
  await page.route("https://tile.openstreetmap.org/**", route => route.abort());
  const me = await page.request.get("/api/me");
  assert.equal(me.status(),200);
  const actor = (await me.json()).data;
  assert.equal(actor.handle, handle);
  const path = actor.role === "citizen" ? "/citizen" : "/authority/" + actor.role;
  const response = await page.goto(path);
  assert.equal(response.status(),200);
  await page.getByRole("heading",{level:1}).first().waitFor();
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
// Only render local fixture dashboards, before opening any private photo.
// Never capture browser storage, traces, request bodies or sign-in screens.
async function inspectDashboard(page, name) {
  const path = name === "citizen" ? "/citizen" : "/authority/verifier";
  const initialViewport = page.viewportSize();
  const header = page.getByRole("banner");
  for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({width, height});
    const brand = await header.getByRole("link", {name:/CivicShield/}).boundingBox();
    const action = width >= 1024 ? /^Account,/ : name === "citizen" ? "Open menu" : "Open authority navigation";
    const right = await button(header, action).boundingBox();
    assert.ok(brand && brand.x >= 0 && brand.x <= 40, "Brand should be at the left edge at " + width);
    assert.ok(right && Math.abs(right.x + right.width - width) <= 40, "Account or menu must align right at " + width);
    if (width >= 1024) {
      await expect(header.locator('nav:visible a[aria-current="page"]')).toHaveAttribute("href", path);
    }
    if (name === "verifier") {
      const status = page.getByRole("combobox", {name:"Filter ticket status"});
      await expect(status).toBeVisible();
      assert.ok(await status.evaluate(el => parseFloat(getComputedStyle(el).paddingRight) >= 32));
    }
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({colorScheme});
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await fits(page);
      if (process.env.UI_CAPTURE_DIR) {
        assert.equal(page.url(), origin + path);
        await page.screenshot({
          path:join(process.env.UI_CAPTURE_DIR, `${name}-${width}-${colorScheme}.png`),
          animations:"disabled",
        });
      }
    }
  }
  await page.setViewportSize(initialViewport);
}
try {
  await start();
  console.log("Starting real Auth and Storage workflow");
  const citizen = await login("citizen", true);
  await citizen.getByText(/Synthetic overdue example/).waitFor();
  await inspectDashboard(citizen, "citizen");
  await citizen.goto("/citizen/report");
  await expect(citizen.locator(".leaflet-tile-pane")).toHaveCSS("filter", "invert(1) hue-rotate(180deg) brightness(1.12) contrast(0.88) saturate(0.44)");
  const description = "Synthetic v0.2 road report " + randomUUID().slice(0, 8);
  await citizen.getByLabel("Description", { exact: true }).fill(description);
  await citizen.getByLabel("Hazard photo (required)").setInputFiles(photo);
  await expect(citizen.getByRole("button",{name:"Submit report"})).toBeDisabled();
  await citizen.locator("#report-category").selectOption("pothole");
  await citizen.getByText(/Advanced location/).click();
  await citizen.locator("#loc-lat").fill("23.5211");
  await citizen.locator("#loc-lng").fill("87.3111");
  await fits(citizen);
  const report = await submit(citizen, button(citizen, "Submit report"), "reports");
  assert.ok(report.photo_id && report.status === "pending");
  const verifier = await login("verifier");
  const card = verifier.getByRole("article").filter({ hasText: description });
  await card.waitFor();
  await inspectDashboard(verifier, "verifier");
  await inspectPhoto(card, "View report photo");
  await card.getByLabel("Review reason (required)").fill("Synthetic evidence reviewed");
  await card.getByLabel(/Publish to public map/).check();
  await card.getByLabel("Public summary").fill("Public road damage");
  await card.getByLabel("Include reviewed public photo").check();
  await card.getByLabel(/I reviewed this copy/).check();
  const { ticket } = await submit(verifier, button(card, "Approve & route"), "reports/" + report.id + "/review");
  assert.equal(ticket.status, "assigned");
  await expect(verifier.getByText(/Report approved and ticket/)).toBeVisible();
  assert.equal(ticket.department_id, "10000000-0000-4000-8000-000000000001");
  const guest = await browser.newPage({ baseURL: origin });
  await guest.route("https://tile.openstreetmap.org/**", route => route.abort());
  await guest.goto("/");
  await expect(guest.getByRole("list",{name:"Visible hazards"}).getByText("Pothole").first()).toBeVisible();
  await expect(guest.getByText(description)).toHaveCount(0);
  const map = await guest.request.get("/api/public/hazards?city=durgapur&bbox=87.2,23.4,87.4,23.6");
  assert.ok((await map.json()).data.items.some(item => item.id === ticket.hazard_id));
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
  await expect(roads.locator("input[capture=environment]")).toHaveCount(1);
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
  // Drop the first response only AFTER the real database commit.
  const complaintUrl = "**/api/" + path + "/complaints";
  let firstId;
  await citizen.route(complaintUrl, async route => {
    firstId = route.request().postDataJSON().request_id;
    const committed = await route.fetch();
    assert.ok(committed.ok());
    await route.abort("failed");
  }, {times:1});
  await button(citizen, "Submit complaint").click();
  await expect(citizen.getByText(/Request failed|Check your connection/i).first()).toBeVisible();
  await citizen.reload();
  await citizen.getByText("Logged complaints (1)").waitFor();
  await citizen.locator("#complaint-reason").fill("Synthetic complaint for supervisor");
  const retried = citizen.waitForRequest(complaintUrl);
  await submit(citizen, button(citizen, "Submit complaint"), path + "/complaints");
  assert.ok(firstId);
  assert.equal((await retried).postDataJSON().request_id, firstId);
  await citizen.reload();
  await citizen.getByText("Logged complaints (1)").waitFor();
  await citizen.locator("#reopen-reason").fill("Synthetic recurrence");
  await submit(citizen, button(citizen, "Request reopen"), path + "/reopen");
  await expect(citizen.getByText(/Reopen request submitted/)).toBeVisible();
  await verifier.reload();
  await verifier.getByRole("combobox",{name:"Filter ticket status"}).selectOption("reopen_pending");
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
  await inspectPhoto(fresh, "Load photo");
  await fits(fresh);
  const history = (await (await fresh.request.get("/api/" + path)).json()).data;
  assert.equal(history.ticket.status, "in_progress");
  assert.equal(history.proofs[0].status, "approved");
  assert.equal(history.reopen_requests[0].status, "approved");
  assert.equal(pageError, false);
  await browser.close();
  // Playwright edge cases still pass through the same server-side guards.
  execFileSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test"], {
    env: {...process.env, CIVICSHIELD_LOCAL_AUTH:"1"}, stdio:"inherit"
  });
  console.log("Passed five-role Chromium workflow, mobile viewport, private images and persistence after server restart");
} finally {
  await browser.close();
  await stop();
}
