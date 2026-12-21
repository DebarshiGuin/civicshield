import { expect, test, type Page } from "@playwright/test";
import { uiCatalog, uiIdentities, uiReports, uiTickets, uiTicketDetails } from "../../src/fixtures/ui";
import { CreateReport, Proof, ProofReview, type Role } from "../../src/lib/contracts";

const photo = {
  name: "demo.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
};
const mediaId = "90000000-0000-4000-8000-000000000001";
const pending = { status: 501, json: { error: { code: "NOT_IMPLEMENTED", message: "Pending Stage B" } } };
const unauth = { status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Sign in required" } } };

async function signIn(page: Page, role: Role) {
  await page.route("**/api/me", r => r.fulfill({ json: { data: uiIdentities[role] } }));
}

test.beforeEach(async ({ page }) => {
  await page.route("https://*.tile.openstreetmap.org/**", r => r.abort());
});

test("login follows the returned role, reports failed logout and clears a successful session", async ({ page }) => {
  let active = false;
  let failLogout = true;
  await page.route("**/api/me", r => r.fulfill(active ? { json: { data: uiIdentities.staff } } : unauth));
  await page.route("**/api/session", r => {
    if (r.request().method() === "POST") {
      active = true;
      return r.fulfill({ json: { data: uiIdentities.staff } });
    }
    if (failLogout) return r.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE", message: "Try later" } } });
    active = false;
    return r.fulfill({ json: { data: { signedOut: true } } });
  });
  await page.route("**/api/tickets", r => r.fulfill({ json: { data: [] } }));
  await page.goto("/login");
  await page.getByLabel("Handle").fill("citizen");
  await page.getByLabel("Access secret").fill("synthetic");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByText("No assigned tickets for your department")).toBeVisible();
  const logout = page.getByRole("button", { name: "Sign out" });
  await logout.click();
  await expect(page.getByText("Sign-out failed")).toBeVisible();
  failLogout = false;
  await logout.click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Access secret")).toHaveValue("");
});

test("role mismatch never mounts the admin queue, preview stays isolated on same-path navigation", async ({ page }) => {
  await signIn(page, "citizen");
  const reads: string[] = [];
  await page.route("**/api/{catalog,tickets}", r => {
    reads.push(r.request().url());
    return r.fulfill(pending);
  });
  await page.goto("/admin");
  await expect(page.getByText(/Role mismatch/)).toBeVisible();
  await page.evaluate(() => history.pushState(null, "", "?preview=1"));
  await expect(page.getByText("Synthetic UI preview — no persistence")).toBeVisible();
  await expect(page.getByLabel("Select ticket")).toHaveValue(uiTickets[1].id);
  await page.evaluate(() => history.replaceState(null, "", "/admin"));
  await expect(page.getByText(/Role mismatch/)).toBeVisible();
  await expect(page.getByLabel("Select ticket")).toHaveCount(0);
  expect(reads).toEqual([]);
});

test("queue refresh clears stale records on expiration and surfaces catalog failures", async ({ page }) => {
  await signIn(page, "citizen");
  let expired = false;
  let unavailable = true;
  await page.route("**/api/reports", r => r.fulfill(expired ? unauth : { json: { data: uiReports } }));
  await page.route("**/api/tickets", r => r.fulfill({ json: { data: [] } }));
  await page.route("**/api/catalog", r => r.fulfill(unavailable
    ? { status: 503, json: { error: { code: "UNAVAILABLE", message: "Catalog offline" } } }
    : { json: { data: uiCatalog } }));
  await page.goto("/citizen");
  await expect(page.getByText("Catalog offline")).toBeVisible();
  await expect(page.getByText("No tickets yet")).toHaveCount(0);
  unavailable = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(uiReports[0].description)).toBeVisible();
  expired = true;
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Sign in required")).toBeVisible();
  await expect(page.getByText(uiReports[0].description)).toHaveCount(0);
});

test("report validates manual inputs, uses precise GPS, and retries the same uploaded photo and UUID", async ({ page, context }) => {
  await signIn(page, "citizen");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 23.51, longitude: 87.32, accuracy: 0.4 });
  const uploads: string[] = [];
  const reports: unknown[] = [];
  await page.route("**/api/media", r => {
    uploads.push(r.request().postDataBuffer()!.toString());
    return r.fulfill({ json: { data: { id: mediaId } } });
  });
  await page.route("**/api/reports", r => {
    reports.push(r.request().postDataJSON());
    return r.fulfill(reports.length === 1 ? pending : { status: 201, json: { data: uiReports[1] } });
  });
  await page.goto("/citizen/report");
  await page.getByLabel("Description", { exact: true }).fill("Synthetic report");
  await page.getByLabel("Ward (manual selection)").selectOption("other");
  await page.getByLabel("Latitude").fill("");
  await page.getByLabel("Hazard photo (required)").setInputFiles(photo);
  const submit = page.getByRole("button", { name: "Submit report" });
  await submit.click();
  await expect(page.getByText("Ward is required")).toBeVisible();
  await expect(page.getByText(/Enter latitude/)).toBeVisible();
  expect(uploads).toHaveLength(0);
  await page.getByLabel("Custom ward identifier").fill("demo-3");
  await page.getByRole("button", { name: "Use GPS location" }).click();
  await expect(page.getByText(/GPS fix captured/)).toBeVisible();
  await submit.click();
  await expect(page.getByText("Pending Stage B")).toBeVisible();
  await submit.click();
  await expect(page.getByText("Report submitted", { exact: true })).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toContain('name="purpose"\r\n\r\nreport');
  expect(reports).toHaveLength(2);
  expect(reports[0]).toEqual(reports[1]);
  expect(CreateReport.parse(reports[0])).toMatchObject({
    photo_id: mediaId, ward: "demo-3", location: { source: "gps", accuracy_m: 0.4 },
  });
});

test("a late GPS callback cannot replace a manual pin, and preview never submits", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/**", r => { calls.push(r.request().url()); return r.fulfill(pending); });
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = success => {
      window.addEventListener("finish-gps", () => success({
        coords: { latitude: 23, longitude: 87, accuracy: 10 },
      } as GeolocationPosition));
    };
  });
  await page.goto("/citizen/report?preview=1");
  await page.getByRole("button", { name: "Use GPS location" }).click();
  await page.getByLabel("Latitude").fill("23.6");
  await page.evaluate(() => window.dispatchEvent(new Event("finish-gps")));
  await expect(page.getByLabel("Latitude")).toHaveValue("23.6");
  await expect(page.getByText(/Manual pin \(accuracy: null\)/)).toBeVisible();
  await page.getByLabel("Description", { exact: true }).fill("Synthetic report");
  await page.getByLabel("Hazard photo (required)").setInputFiles(photo);
  await page.getByRole("button", { name: "Submit report" }).click();
  await expect(page.getByText(/Nothing was uploaded/)).toBeVisible();
  expect(calls).toEqual([]);
});

test("proof upload validates length before media, binds the ticket, and leaves closure to a verifier", async ({ page }) => {
  await signIn(page, "staff");
  const ticket = uiTickets[4];
  const uploads: string[] = [];
  await page.route("**/api/tickets", r => r.fulfill({ json: { data: [ticket, uiTickets[3]] } }));
  await page.route("**/api/tickets/" + ticket.id, r => r.fulfill(pending));
  await page.route("**/api/media", r => {
    uploads.push(r.request().postDataBuffer()!.toString());
    return r.fulfill({ json: { data: { id: mediaId } } });
  });
  await page.route("**/api/tickets/" + ticket.id + "/proof", r => r.fulfill(pending));
  await page.goto("/staff");
  await expect(page.getByText("Assigned queue (1)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Acknowledge", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Accept proof/ })).toHaveCount(0);
  await page.getByLabel("After-repair photo (required)").setInputFiles(photo);
  const note = page.getByLabel("Repair description");
  await note.fill("a".repeat(1001));
  const submit = page.getByRole("button", { name: /Upload & submit proof/ });
  await submit.click();
  await expect(page.getByText(/Provide a repair description/)).toBeVisible();
  expect(uploads).toHaveLength(0);
  await note.fill("Synthetic repair");
  const request = page.waitForRequest("**/api/tickets/" + ticket.id + "/proof");
  await submit.click();
  expect(Proof.parse((await request).postDataJSON()).photo_id).toBe(mediaId);
  expect(uploads[0]).toContain('name="purpose"\r\n\r\nproof');
  expect(uploads[0]).toContain(ticket.id);
});

test("verifier ignores late detail responses and submits explicit proof IDs", async ({ page }) => {
  await signIn(page, "verifier");
  const proof = uiTickets[2], closed = uiTickets[3];
  await page.route("**/api/tickets", r => r.fulfill({ json: { data: [proof, closed] } }));
  await page.route("**/api/reports", r => r.fulfill({ json: { data: [] } }));
  const delayed = Promise.withResolvers<void>();
  await page.route("**/api/tickets/" + closed.id, async r => {
    await delayed.promise;
    await r.fulfill({ json: { data: uiTicketDetails[closed.id] } });
  });
  await page.route("**/api/tickets/" + proof.id, r => r.fulfill({ json: { data: uiTicketDetails[proof.id] } }));
  await page.route("**/api/tickets/*/proof-review", r => r.fulfill(pending));
  await page.goto("/verifier");
  const first = page.waitForRequest("**/api/tickets/" + closed.id);
  await page.getByRole("button", { name: /Closed/ }).click();
  await first;
  await expect(page.getByText("Loading ticket detail…")).toBeVisible();
  await page.getByRole("button", { name: /Proof Pending/ }).click();
  const reason = page.getByLabel("Independent proof review reason (required)");
  await expect(reason).toBeVisible();
  const response = page.waitForResponse("**/api/tickets/" + closed.id);
  delayed.resolve();
  await response;
  await reason.fill("Synthetic review");
  const request = page.waitForRequest("**/api/tickets/" + proof.id + "/proof-review");
  await page.getByRole("button", { name: /Accept proof/ }).click();
  expect(ProofReview.parse((await request).postDataJSON()).proof_id).toBe(uiTicketDetails[proof.id].proofs[0].id);
  await expect(page.getByText("Pending Stage B")).toBeVisible();
});

test("admin targets existing IDs, reads priority hours and offers only unassigned tickets", async ({ page }) => {
  await signIn(page, "admin");
  await page.route("**/api/catalog", r => r.fulfill({ json: { data: uiCatalog } }));
  await page.route("**/api/tickets", r => r.fulfill({ json: { data: uiTickets } }));
  await page.route("**/api/admin/**", r => r.fulfill(pending));
  await page.goto("/admin");
  await expect(page.getByLabel("Select ticket").locator("option")).toHaveCount(1);
  await expect(page.getByLabel("Select ticket")).toHaveValue(uiTickets[1].id);
  await page.locator("#dl-priority").selectOption("high");
  await expect(page.getByLabel("Ack hrs")).toHaveValue("4");
  await expect(page.getByLabel("Resolve hrs")).toHaveValue("24");
  const dept = uiCatalog.departments[1];
  await page.getByLabel("Department to edit").selectOption(dept.id);
  await page.getByLabel("Active for routing").uncheck();
  const save = page.waitForRequest("**/api/admin/departments");
  await page.getByRole("button", { name: "Save department" }).click();
  expect((await save).postDataJSON()).toEqual({ ...dept, active: false });
  const rule = uiCatalog.rules[1];
  await page.getByLabel("Routing rule to edit").selectOption(rule.id);
  const route = page.waitForRequest("**/api/admin/rules");
  await page.getByRole("button", { name: "Save routing rule" }).click();
  expect((await route).postDataJSON()).toEqual(rule);
});

test("mobile role screens keep controls accessible, with no duplicate reopen or reassignment", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const path of ["staff", "admin", "supervisor", "verifier", "citizen/report", "citizen/tickets/" + uiTickets[3].id]) {
    await page.goto("/" + path + "?preview=1");
    await expect(page.getByText("Synthetic UI preview — no persistence")).toBeVisible();
    if (path === "supervisor") await expect(page.getByRole("button", { name: "Assign manually" })).toHaveCount(0);
    if (path.includes("tickets/")) {
      await expect(page.getByText("A reopen request is awaiting review.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Request reopen" })).toHaveCount(0);
    }
    await expect(page.locator("button button")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(376);
  }
  expect(errors).toEqual([]);
});

test("supervisor sees complaint-only tickets but can move only escalated active work", async ({ page }) => {
  await signIn(page, "supervisor");
  const complaint = { ...uiTickets[2], escalated: false };
  const overdue = { ...uiTickets[0], escalated: true };
  await page.route("**/api/catalog", r => r.fulfill({ json: { data: uiCatalog } }));
  await page.route("**/api/tickets", r => r.fulfill({ json: { data: [complaint, overdue] } }));
  for (const ticket of [complaint, overdue]) {
    await page.route("**/api/tickets/" + ticket.id, r => r.fulfill({
      json: { data: { ...uiTicketDetails[ticket.id], ticket } },
    }));
  }
  await page.goto("/supervisor");
  await expect(page.getByText("Citizen complaints (1)")).toBeVisible();
  const move = page.getByRole("button", { name: "Reassign ticket" });
  await expect(move).toHaveCount(0);
  await page.getByRole("button", { name: /Assigned/ }).click();
  await expect(move).toBeVisible();
  await expect(page.locator("select option", { hasText: "Demo Roads" })).toHaveCount(0);
});

test("denied geolocation leaves an editable manual pin on mobile", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.grantPermissions([]);
  await page.goto("/citizen/report?preview=1");
  await page.getByRole("button", { name: "Use GPS location" }).click();
  await expect(page.getByText(/GPS unavailable/)).toBeVisible();
  await page.getByLabel("Latitude").fill("23.62");
  await page.getByLabel("Longitude").fill("87.32");
  await expect(page.getByText(/Manual pin \(accuracy: null\)/)).toBeVisible();
  await expect(page.getByLabel("Latitude")).toHaveValue("23.62");
  await expect(page.getByLabel("Longitude")).toHaveValue("87.32");
});
