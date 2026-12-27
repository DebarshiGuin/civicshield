import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  sampleServiceAreas,
  uiCatalog,
  uiReports,
  uiTicketDetails,
  uiTickets,
} from "../fixtures/ui";
import {
  CreateReport,
  Proof,
  ProofReview,
  Review,
  type Role,
} from "../../src/lib/contracts";
import { session, sql } from "../integration/test-auth.mjs";

const photo = {
  name: "demo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  ),
};
const mediaId = "90000000-0000-4000-8000-000000000001";
const unauth = {
  status: 401,
  json: { error: { code: "UNAUTHENTICATED", message: "Sign in required" } },
};
const unavailable = {
  status: 503,
  json: { error: { code: "UNAVAILABLE", message: "Backend unavailable" } },
};

async function signIn(page: Page, role: Role) {
  const auth = await session(role === "staff" ? "roads" : role);
  auth.simulateGoogle();
  await page.context().addCookies(auth.state.cookies.map(cookie => ({ ...cookie, sameSite:"Lax" as const })));
  const me = await page.request.get("/api/me");
  expect(me.status()).toBe(200);
  expect((await me.json()).data.role).toBe(role);
  return auth.uid;
}

test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await page.route("**/api/public/service-areas", (r) =>
    r.fulfill({ json: { data: sampleServiceAreas } })
  );
});

test("report defaults ward to unmapped, blocks outside service area, and retries identical payload", async ({
  page,
}) => {
  await signIn(page, "citizen");
  const uploads: string[] = [];
  const reports: unknown[] = [];
  await page.route("**/api/media", (r) => {
    uploads.push(r.request().postDataBuffer()!.toString());
    return r.fulfill({ json: { data: { id: mediaId } } });
  });
  await page.route(/\/api\/reports(?:\?.*)?$/, (r) => {
    reports.push(r.request().postDataJSON());
    return r.fulfill(
      reports.length === 1
        ? unavailable
        : { status: 201, json: { data: uiReports[1] } }
    );
  });

  await page.goto("/citizen/report");
  await expect(page.getByText(/server checks the pin against verified wards/i)).toBeVisible();
  await expect(page.getByLabel("Ward reference")).toHaveCount(0);

  await page.getByText(/Advanced location/).click();
  await page.locator("#report-category").selectOption("pothole");
  // Out-of-area pin disables submit
  await page.getByLabel("Latitude").fill("22.57");
  await page.getByLabel("Longitude").fill("88.36");
  await expect(
    page.getByText(/outside supported reporting areas/i)
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Submit report" })
  ).toBeDisabled();

  // Move back inside Durgapur
  await page.getByLabel("Latitude").fill("23.52");
  await page.getByLabel("Longitude").fill("87.31");
  await page.getByLabel("Description", { exact: true }).fill("Damaged road surface");
  await page.getByLabel("Hazard photo (required)").setInputFiles(photo);

  const submit = page.getByRole("button", { name: "Submit report" });
  await submit.click();
  await expect(page.getByText("Backend unavailable")).toBeVisible();
  await submit.click();
  await expect(page.getByText("Report submitted", { exact: true })).toBeVisible();

  expect(uploads).toHaveLength(1);
  expect(reports).toHaveLength(2);
  expect(reports[0]).toEqual(reports[1]);
  expect(CreateReport.parse(reports[0])).toMatchObject({
    photo_id: mediaId,
    ward: "unmapped",
    city: "durgapur",
  });
});

test("verifier sends publish_public on approval and forces false on rejection", async ({
  page,
}) => {
  await signIn(page, "verifier");
  const pendingReport = uiReports[1];
  const payloads: unknown[] = [];
  await page.route(/\/api\/reports(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [pendingReport] } })
  );
  await page.route(/\/api\/tickets(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [] } })
  );
  await page.route(`**/api/reports/${pendingReport.id}/review`, (r) => {
    payloads.push(r.request().postDataJSON());
    return r.fulfill(unavailable);
  });

  await page.goto("/authority/verifier");
  await page
    .getByLabel("Review reason (required)")
    .fill("Verified hazard location");
  await page.getByLabel(/Publish to public map/).check();
  await page.getByLabel("Public summary").fill("Road surface needs repair");
  await page.getByRole("button", { name: /Approve/ }).click();
  await expect(page.getByText("Backend unavailable")).toBeVisible();
  expect(Review.parse(payloads[0]).publish_public).toBe(true);

  await page.getByRole("button", { name: /Reject report/ }).click();
  await expect.poll(() => payloads.length).toBe(2);
  expect(Review.parse(payloads[1]).publish_public).toBe(false);
});

for (const cancellable of [true, false]) {
test(`verifier ${cancellable ? "cancels obsolete reads" : "ignores late detail responses"} and submits explicit proof IDs`, async ({
  page,
}) => {
  await signIn(page, "verifier");
  const proof = uiTickets[2],
    closed = uiTickets[3];
  await page.route(/\/api\/tickets(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [proof, closed] } })
  );
  await page.route(/\/api\/reports(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [] } })
  );
  // Also exercise a transport that delivers a response despite the abort.
  await page.addInitScript(({cancellable, path}) => {
    const send = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.pathname === path && init?.signal) {
        init.signal.addEventListener("abort", () => {
          document.documentElement.dataset.detailCancelled = "true";
        }, {once:true});
        if (!cancellable) return send(input, {...init, signal:null});
      }
      return send(input, init);
    };
  }, {cancellable, path:"/api/tickets/" + closed.id});
  const delayed = Promise.withResolvers<void>();
  await page.route("**/api/tickets/" + closed.id, async (r) => {
    await delayed.promise;
    await r.fulfill({ json: { data: uiTicketDetails[closed.id] } });
  });
  await page.route("**/api/tickets/" + proof.id, (r) =>
    r.fulfill({ json: { data: uiTicketDetails[proof.id] } })
  );
  await page.route("**/api/tickets/*/proof-review", (r) =>
    r.fulfill(unavailable)
  );

  await page.goto("/authority/verifier");
  const first = page.waitForRequest("**/api/tickets/" + closed.id);
  await page.getByRole("button", { name: /Closed/ }).click();
  await first;
  await expect(page.getByText("Loading ticket detail…")).toBeVisible();
  await page.getByRole("button", { name: /Proof pending/ }).click();
  const reason = page.getByLabel("Independent proof review reason (required)");
  await expect(reason).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-detail-cancelled", "true");
  const response = cancellable ? null : page.waitForResponse("**/api/tickets/" + closed.id);
  delayed.resolve();
  if (response) expect((await response).status()).toBe(200);
  await expect(reason).toBeVisible();
  await reason.fill("Verified repair");
  const request = page.waitForRequest(
    "**/api/tickets/" + proof.id + "/proof-review"
  );
  await page.getByRole("button", { name: /Accept proof/ }).click();
  expect(ProofReview.parse((await request).postDataJSON()).proof_id).toBe(
    uiTicketDetails[proof.id].proofs[0].id
  );
});

}

test("staff proof upload validates length, binds ticket, and leaves closure to verifier", async ({
  page,
}) => {
  await signIn(page, "staff");
  const ticket = uiTickets[4];
  const uploads: string[] = [];
  await page.route(/\/api\/tickets(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [ticket, uiTickets[3]] } })
  );
  await page.route("**/api/tickets/" + ticket.id, (r) =>
    r.fulfill(unavailable)
  );
  await page.route("**/api/media", (r) => {
    uploads.push(r.request().postDataBuffer()!.toString());
    return r.fulfill({ json: { data: { id: mediaId } } });
  });
  await page.route("**/api/tickets/" + ticket.id + "/proof", (r) =>
    r.fulfill(unavailable)
  );

  await page.goto("/authority/staff");
  await expect(page.getByText("Assigned queue (1)")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Acknowledge", exact: true })
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: /Accept proof/ })).toHaveCount(
    0
  );
  await page.getByLabel("After-repair photo (required)").setInputFiles(photo);
  const note = page.getByLabel("Repair description");
  await note.fill("a".repeat(1001));
  const submit = page.getByRole("button", { name: /Upload & submit proof/ });
  await submit.click();
  await expect(page.getByText(/Provide a repair description/)).toBeVisible();
  expect(uploads).toHaveLength(0);
  await note.fill("Repair complete");
  const request = page.waitForRequest(
    "**/api/tickets/" + ticket.id + "/proof"
  );
  await submit.click();
  expect(Proof.parse((await request).postDataJSON()).photo_id).toBe(mediaId);
  expect(uploads[0]).toContain(ticket.id);
});

test("supervisor sees complaint-only ticket read-only and reassigns escalated active work", async ({
  page,
}) => {
  await signIn(page, "supervisor");
  const complaint = { ...uiTickets[2], escalated: false };
  const overdue = { ...uiTickets[0], escalated: true };
  await page.route("**/api/catalog", (r) =>
    r.fulfill({ json: { data: uiCatalog } })
  );
  await page.route(/\/api\/tickets(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [complaint, overdue] } })
  );
  for (const ticket of [complaint, overdue]) {
    await page.route("**/api/tickets/" + ticket.id, (r) =>
      r.fulfill({ json: { data: { ...uiTicketDetails[ticket.id], ticket } } })
    );
  }
  await page.goto("/authority/supervisor");
  await expect(page.getByText("Citizen complaints (1)")).toBeVisible();
  const move = page.getByRole("button", { name: "Reassign ticket" });
  await expect(move).toHaveCount(0);
  await page.getByRole("button", { name: /Assigned/ }).click();
  await expect(move).toBeVisible();
  await expect(
    page.locator("select option", { hasText: "Demo Roads" })
  ).toHaveCount(0);
});

test("admin targets existing IDs and offers only unassigned tickets", async ({
  page,
}) => {
  await signIn(page, "admin");
  await page.route("**/api/catalog", (r) =>
    r.fulfill({ json: { data: uiCatalog } })
  );
  await page.route(/\/api\/tickets(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: uiTickets } })
  );
  const detail = uiTicketDetails[uiTickets[1].id];
  await page.route("**/api/tickets/"+uiTickets[1].id, r=>r.fulfill({json:{data:detail}}));
  await page.route("**/api/admin/**", (r) => r.fulfill(unavailable));

  await page.goto("/authority/admin");
  await expect(page.getByLabel("Select ticket").locator("option")).toHaveCount(
    1
  );
  await expect(page.getByLabel("Select ticket")).toHaveValue(uiTickets[1].id);
  await expect(page.getByText(detail.report.description)).toBeVisible();
  await page.getByRole("button", {name:"Departments & deadlines"}).click();
  await expect(page.getByRole("list",{name:"Departments"})).toHaveAttribute("tabindex","0");
  await page.locator("#dl-priority").selectOption("high");
  await expect(page.getByLabel("Ack hrs")).toHaveValue("4");
  await expect(page.getByLabel("Resolve hrs")).toHaveValue("24");

  await page.getByRole("button", {name:"Routing rules", exact:true}).click();
  const findRules = page.getByRole("searchbox", { name: "Find routing rules" });
  const editor = page.getByLabel("Routing rule to edit");
  const table = page.getByRole("table", { name: "City and ward assignments" });
  await editor.selectOption(uiCatalog.rules[0].id);
  await findRules.fill("burdwan wiring");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table).toContainText("Demo Electrical");
  await expect(editor).toHaveValue(uiCatalog.rules[0].id);
  await findRules.fill("unmatched");
  await expect(table).toContainText("No rules match this search");
  await expect(editor).toHaveValue(uiCatalog.rules[0].id);
});

test("citizen queue clears stale data on session expiration", async ({
  page,
}) => {
  await signIn(page, "citizen");
  let expired = false;
  await page.route(/\/api\/reports(?:\?.*)?$/, (r) =>
    r.fulfill(expired ? unauth : { json: { data: uiReports } })
  );
  await page.route(/\/api\/tickets(?:\?.*)?$/, (r) =>
    r.fulfill({ json: { data: [] } })
  );
  await page.route("**/api/catalog", (r) =>
    r.fulfill({ json: { data: uiCatalog } })
  );
  await page.goto("/citizen");
  await expect(page.getByText(uiReports[0].description)).toBeVisible();
  expired = true;
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Sign in required")).toBeVisible();
  await expect(page.getByText(uiReports[0].description)).toHaveCount(0);
});


test("citizen cannot open authority pages even with a forged client identity", async ({page}) => {
  await signIn(page,"citizen");
  await page.route("**/api/me",r=>r.fulfill({json:{data:{role:"admin"}}}));
  for (const path of ["/authority","/authority/admin?preview=1","/authority/verifier","/staff"]) {
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole("heading",{name:"Page not found"})).toBeVisible();
    await expect(page.getByRole("link",{name:"Public map"})).toHaveAttribute("href","/");
  }
});

for (const reason of ["revoked", "expired"]) {
  test(`a ${reason} Auth session clears the queue and denies fresh navigation`, async ({ page }) => {
    const uid = await signIn(page, "citizen");
    await page.goto("/citizen");
    await expect(page.getByText(/Synthetic overdue example/)).toBeVisible();
    if (reason === "expired") {
      sql(`update auth.sessions set not_after=now()-interval '1 minute' where user_id='${uid}';`);
    } else {
      sql(`delete from auth.sessions where user_id='${uid}';`);
    }
    await page.getByRole("button",{name:"Refresh",exact:true}).click();
    await expect(page.getByText("Sign in required",{exact:true})).toBeVisible();
    await expect(page.getByText(/Synthetic overdue example/)).toHaveCount(0);
    await page.goto("/citizen");
    await expect(page).toHaveURL(/\/login\?next=/);
  });
}

test("workspace follows independent cursors and clears sensitive records on revocation", async ({page}) => {
  await signIn(page,"citizen");
  let revoked = false;
  await page.route("**/api/reports**",r=>{
    if (revoked) return r.fulfill({status:403,json:{error:{code:"FORBIDDEN",message:"Account disabled"}}});
    if (new URL(r.request().url()).searchParams.get("cursor")==="older")
      return r.fulfill({json:{data:[uiReports[1]]}});
    return r.fulfill({headers:{"X-Next-Cursor":"older"},json:{data:[uiReports[0]]}});
  });
  await page.goto("/citizen");
  const older = page.getByRole("button",{name:"Load older records"});
  await older.click();
  await expect(page.getByText(uiReports[1].description)).toBeVisible();
  await expect(older).toHaveCount(0);
  revoked = true;
  await page.getByRole("button",{name:"Refresh",exact:true}).click();
  await expect(page.getByText("Account disabled")).toBeVisible();
  await expect(page.getByText(uiReports[1].description)).toHaveCount(0);
});

test("report form shows coverage warning, preserves manual pin on denied GPS, and keeps state across theme switch", async ({
  page,
}) => {
  await signIn(page, "citizen");
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_s, error) => {
      error?.({ code: 1, message: "Denied" } as GeolocationPositionError);
    };
  });

  await page.goto("/citizen/report?city=bardhaman");
  await expect(page).toHaveTitle("Report a hazard — CivicShield");
  await expect(page.locator("#report-city")).toHaveValue("bardhaman");

  await page.getByText(/Advanced location/).click();
  await page.locator("#loc-lat").fill("23.22");
  await page.getByRole("button", { name: "Use GPS location" }).click();
  await expect(page.locator("#loc-lat")).toHaveValue("23.22");
  await expect(page.getByText(/permission denied/i)).toBeVisible();

  await page.locator("#loc-lat").fill("22.57");
  await page.locator("#loc-lng").fill("88.36");
  await expect(
    page.getByText(/outside supported reporting areas \(Burdwan\)/i)
  ).toBeVisible();

  await page.locator("#report-description").fill("Large pothole near crossing");
  await page.getByRole("button", {name: /Appearance/}).click();
  await page
    .locator("fieldset:visible")
    .first()
    .getByRole("radio", { name: "Dark" })
    .check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".leaflet-tile-pane")).toHaveCSS("filter", "invert(1) hue-rotate(180deg) brightness(1.12) contrast(0.88) saturate(0.44)");
  await expect(page.locator(".leaflet-container")).toHaveCSS("background-color", "rgb(28, 28, 31)");
  await expect(page.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
  await expect(page.locator(".leaflet-control-zoom-in")).toHaveCSS("filter", "none");
  await expect(page.locator("#report-description")).toHaveValue(
    "Large pothole near crossing"
  );
  await expect(page.locator("#loc-lat")).toHaveValue("22.57");
});


test("authority verifier queue loads with a real session and the drawer supports keyboard dismissal", async ({page}) => {
  await signIn(page, "verifier");
  await page.setViewportSize({width:375,height:812});
  await page.goto("/authority/verifier");
  await expect(page).toHaveTitle("Verifier queue — CivicShield");
  await expect(page.getByRole("heading", {name:"Verifier queue"})).toBeVisible();
  await expect(page.getByText(/Pending reports \(/)).toBeVisible();
  const menu = page.getByRole("button", {name:"Open authority navigation"});
  await menu.press("Enter");
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button",{name:"Close navigation drawer"})).toBeFocused();
  await expect(drawer.getByRole("button",{name:"Sign out"})).toBeEnabled();
  await expect(drawer.locator('nav a[aria-current="page"]')).toHaveAttribute("href", "/authority/verifier");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(menu).toBeFocused();
});

test("guest city survives the Google handoff and the protected report respects disabled coverage", async ({page}) => {
  await page.goto("/");
  await page.getByLabel("City",{exact:true}).selectOption("bardhaman");
  const link = page.getByRole("link", { name: "Report a hazard", exact: true });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute("href", "/login?next=%2Fcitizen%2Freport");
  await link.click();
  await expect(page.getByRole("link",{name:"Continue with Google"})).toHaveAttribute("href","/api/auth/google?next=%2Fcitizen%2Freport");
  // The provider exchange itself requires a live Google rehearsal.
  await signIn(page,"citizen");
  await page.unroute("**/api/public/service-areas");
  await page.goto("/citizen/report");
  await expect(page.locator("#report-city")).toHaveValue("bardhaman");
  await expect(page.getByText(/New hazard reporting is currently disabled for Burdwan/)).toBeVisible();
  await expect(page.locator('form button[type="submit"]')).toBeDisabled();
});

test("a server coverage rejection refreshes availability without discarding the draft", async ({page}) => {
  await signIn(page, "citizen");
  await page.goto("/citizen/report");
  const submit = page.getByRole("button",{name:"Submit report"});
  await expect(page.getByRole("button",{name:"Submit report"})).toBeDisabled();
  await page.getByText(/Advanced location/).click();
  await page.locator("#loc-lat").fill("23.5211");
  await page.locator("#loc-lng").fill("87.3111");
  await expect(submit).toBeDisabled();
  await page.locator("#report-category").selectOption("pothole");
  await expect(submit).toBeEnabled();
  await page.getByLabel("Description",{exact:true}).fill("Damaged crossing");
  await page.getByLabel("Hazard photo (required)").setInputFiles(photo);
  await page.route("**/api/media", r => r.fulfill({json:{data:{id:mediaId}}}));
  await page.route(/\/api\/reports(?:\?.*)?$/, r => r.fulfill({
    status:400, json:{error:{code:"BAD_REQUEST",message:"Location outside an enabled service area"}},
  }));
  await page.route("**/api/public/service-areas", r => r.fulfill({
    json:{data:sampleServiceAreas.map(area => ({...area,reporting_enabled:false}))},
  }));
  await submit.click();
  await expect(page.locator('form button[type="submit"]')).toBeDisabled();
  await expect(page.getByText(/New hazard reporting is currently disabled for Durgapur/)).toBeVisible();
  await expect(page.getByLabel("Description",{exact:true})).toHaveValue("Damaged crossing");
});

test("large phone JPEG rotates and fits, bad photos clear previous evidence",async({page})=>{
  await signIn(page,"citizen");
  await page.goto("/citizen/report");
  const input=page.getByLabel("Hazard photo (required)");
  const buffer=await sharp(randomBytes(1800*1200*3),{raw:{width:1800,height:1200,channels:3}})
    .withMetadata({orientation:6}).jpeg({quality:100,chromaSubsampling:"4:4:4"}).toBuffer();
  expect(buffer.length).toBeGreaterThan(3145728);
  await input.setInputFiles({buffer,mimeType:"image/jpeg",name:"camera.jpg"});
  const preview=page.getByAltText("Selected photo preview");
  await expect(preview).toHaveJSProperty("naturalHeight",1800);
  await expect(preview).toHaveJSProperty("naturalWidth",1200);
  expect(await preview.evaluate(async el=>(await fetch((el as HTMLImageElement).src)).blob().then(blob=>blob.size))).toBeLessThan(2097152);
  await input.setInputFiles({buffer:buffer.subarray(0,100),mimeType:"image/jpeg",name:"bad.jpg"});
  await expect(page.getByText(/Cannot read this photo/)).toBeVisible();
  await expect(preview).toHaveCount(0);
});

test("manual changes and city changes supersede GPS, inaccurate fixes warn",async({page})=>{
  await signIn(page,"citizen");
  await page.addInitScript(()=>{
    navigator.geolocation.getCurrentPosition=success=>{
      window.addEventListener("test-position",()=>success({
        coords:{latitude:23.52,longitude:87.31,accuracy:450}
      } as GeolocationPosition),{once:true});
    };
  });
  await page.goto("/citizen/report");
  const gps=page.getByRole("button",{name:"Use GPS location"});
  const fix=()=>page.evaluate(()=>window.dispatchEvent(new Event("test-position")));
  await page.getByText(/Advanced location/).click();
  const lat=page.locator("#loc-lat");
  await gps.click();
  await lat.fill("23.51");
  await fix();
  await expect(lat).toHaveValue("23.51");
  await gps.click();
  await fix();
  await expect(page.getByText(/Low GPS accuracy/)).toBeVisible();
  await gps.click();
  await page.locator("#report-city").selectOption("bardhaman");
  await fix();
  await expect(lat).toHaveValue("");
  await expect(page.locator("#loc-lng")).toHaveValue("");
});

test("verifier pagination keeps status cursors independent and merges closed reopen matches", async({page})=>{
  await signIn(page,"verifier");
  const seen: string[]=[];
  await page.route(/\/api\/(tickets|reports)\?.*$/,r=>{
    const params = new URL(r.request().url()).searchParams;
    const status=params.get("status");
    const cursor=params.get("cursor");
    seen.push(status+":"+cursor);
    const data=status==="pending" ? [uiReports[1]] : status==="proof_pending" ? [uiTickets[2]] : [uiTickets[3]];
    return r.fulfill({headers:cursor?{}:{"X-Next-Cursor":"next-"+status},json:{data}});
  });
  await page.goto("/authority/verifier");
  await page.getByRole("button",{name:"Load older records"}).click();
  await expect(page.getByText(/Counts show loaded matches/)).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Load older records"})).toHaveCount(0);
  for(const status of ["pending","proof_pending","closed","reopen_pending"]) {
    expect(seen).toContain(status+":null");
    expect(seen).toContain(status+":next-"+status);
  }
  await expect(page.getByRole("button",{name:/Closed/})).toHaveCount(1);
  await page.getByLabel("Filter ticket status").selectOption("reopen_pending");
  await expect(page.getByRole("button",{name:/Closed/})).toHaveCount(1);
  await expect(page.getByRole("button",{name:/Proof pending/})).toHaveCount(0);
});

test("report review reflects the pin and preserves a draft when navigation is cancelled", async ({page}) => {
  await signIn(page, "citizen");
  await page.goto("/citizen/report");
  await page.locator("#report-description").fill("Broken drain");
  await expect(page.getByText("12 / 1000")).toBeVisible();
  await page.getByText(/Advanced location/).click();
  await page.locator("#loc-lat").fill("23.521");
  await page.locator("#loc-lng").fill("87.313");
  await expect(page.getByText(/Pin selected · 23.52100, 87.31300/)).toBeVisible();
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("link", {name:"Cancel", exact:true}).click();
  await expect(page.locator("#report-description")).toHaveValue("Broken drain");
  await page.locator("#report-city").selectOption("bardhaman");
  await expect(page.getByText(/Pin selected ·/)).toHaveCount(0);
  await expect(page.getByRole("button", {name:"Submit report"})).toBeDisabled();
});

test("account menu restores focus and saves only the active citizen profile",async({page})=>{
  await signIn(page,"citizen");
  await page.goto("/citizen");
  const account=page.getByRole("button",{name:/Account,/});
  await account.click();
  const profile=page.getByRole("menuitem",{name:"My profile"});
  await expect(profile).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.click();
  await profile.click();
  await page.getByLabel("Display name").fill("Local pilot");
  await expect(page.getByLabel("Preferred city")).toHaveCount(0);
  await page.getByRole("button",{name:"Save changes"}).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await expect(account).toHaveAccessibleName("Account, Local pilot");
  await account.click();
  await page.getByRole("menuitem",{name:"Preferences"}).click();
  await expect(page).toHaveURL(/citizen\/preferences$/);
  await expect(page).toHaveTitle("Preferences — CivicShield");
  await expect(page.getByLabel("Display name")).toHaveCount(0);
  await page.getByLabel("Preferred city").selectOption("bardhaman");
  await page.getByLabel("Sign-in appearance").selectOption("dark");
  await page.getByRole("button",{name:"Save changes"}).click();
  await expect(page.getByText("Preferences saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Preferred city")).toHaveValue("bardhaman");
  await page.goto("/citizen/profile");
  await expect(page.getByLabel("Display name")).toHaveValue("Local pilot");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect(page.getByText(/Verified email/)).toBeVisible();
  await page.goto("/citizen/report");
  await expect(page.locator("#report-category")).toHaveValue("");
  await expect(page.locator("#report-category optgroup option")).toHaveCount(18);
  await expect(page.locator('#report-category option[value="other"]')).toHaveCount(0);
});

test("literal search words are independent from default sort and view", async({page})=>{
  await signIn(page,"citizen");
  await page.goto("/citizen");
  for(const q of ["all","latest"]){
    const query=page.waitForResponse(r=>{
      const url=new URL(r.url());
      return url.pathname==="/api/reports" && url.searchParams.get("q")===q;
    });
    await page.getByLabel("Search reports and tickets").fill(q);
    expect((await query).status()).toBe(200);
  }
});

test("native camera and gallery share preparation and preserve a cancelled selection", async ({page}) => {
  await signIn(page, "citizen");
  await page.goto("/citizen/report");
  await expect(page.locator("#loc-lat")).toBeHidden();
  const camera = page.locator("#report-photo-camera");
  const gallery = page.locator("#report-photo");
  await expect(camera).toHaveAttribute("capture","environment");
  expect(await gallery.getAttribute("capture")).toBeNull();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button",{name:"Take photo"}).click();
  await (await chooser).setFiles(photo);
  const preview = page.getByAltText("Selected photo preview");
  await expect(preview).toBeVisible();
  const original = await preview.getAttribute("src");
  await camera.dispatchEvent("cancel");
  await expect(preview).toHaveAttribute("src",original!);
  await expect(page.getByRole("button",{name:"Retake photo"})).toBeVisible();
  await gallery.setInputFiles(photo);
  await expect(preview).toBeVisible();
  await expect(preview).not.toHaveAttribute("src",original!);
  await page.getByRole("button",{name:"Remove",exact:true}).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Choose image"})).toBeEnabled();
});

test("first report shortcut appears only after an empty queue resolves", async ({page}) => {
  await signIn(page,"citizen");
  const release = Promise.withResolvers<void>();
  await page.route(/\/api\/(reports|tickets)(\?.*)?$/,async route=>{
    await release.promise;
    await route.fulfill({json:{data:[]}});
  });
  await page.goto("/citizen");
  await expect(page.getByText(/Loading your reports and tickets/)).toBeVisible();
  await expect(page.getByText("No reports yet")).toHaveCount(0);
  release.resolve();
  const empty=page.getByText("No reports yet").locator("..");
  await expect(empty.getByRole("link",{name:"Report a hazard"})).toHaveAttribute("href","/citizen/report");
});
