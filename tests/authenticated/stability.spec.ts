import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { sampleServiceAreas, uiCatalog, uiReports, uiTicketDetails, uiTickets } from "../fixtures/ui";
import { signIn } from "./sign-in";

const unavailable = {
  status: 503,
  json: {error: {code: "UNAVAILABLE", message: "Temporarily unavailable"}},
};
const mediaId = "90000000-0000-4000-8000-000000000001";
const reports = /\/api\/reports(?:\?.*)?$/;
const tickets = /\/api\/tickets(?:\?.*)?$/;
const image = () => sharp({create:{width:48,height:32,channels:3,background:"blue"}}).webp().toBuffer();

test("mask editing retains focus and approval requires the current rendered preview", async ({page}) => {
  await signIn(page, "verifier");
  const report = {...uiReports[1], photo_id:mediaId};
  await page.route(reports, r => r.fulfill({json:{data:[report]}}));
  await page.route(tickets, r => r.fulfill({json:{data:[]}}));
  const webp = await image();
  let broken = false;
  const delayed = Promise.withResolvers<void>();
  await page.route("**/api/media/preview", async r => {
    if (r.request().postDataJSON().masks[0]?.x === 250) await delayed.promise;
    await r.fulfill({contentType:"image/webp", body:broken ? Buffer.from("invalid") : webp});
  });
  await page.goto("/authority/verifier");
  const publish = page.getByLabel(/Publish to public map/);
  await publish.check();
  await page.getByLabel("Public summary").fill("Damaged drain");
  await page.getByLabel("Review reason (required)").fill("Verified");
  await page.getByLabel("Include reviewed public photo").check();
  const confirm = page.getByLabel(/I reviewed this copy/);
  const approve = page.getByRole("button", {name:"Approve & route"});
  await confirm.check();
  const pending = page.waitForRequest("**/api/media/preview");
  await page.getByRole("button",{name:"Add mask by keyboard"}).click();
  await pending;
  await expect(approve).toBeDisabled();
  const slider = page.getByRole("slider",{name:"x", exact:true});
  await slider.focus();
  for (let i=0; i<4; i++) await page.keyboard.press("ArrowRight");
  await expect(slider).toBeFocused();
  await expect(slider).toHaveValue("254");
  await confirm.check();
  const url = await page.getByAltText("Public photo preview").getAttribute("src");
  delayed.resolve();
  await expect(confirm).toBeChecked();
  await expect(page.getByAltText("Public photo preview")).toHaveAttribute("src", url!);
  await page.getByLabel("Public location").selectOption("withheld");
  await expect(confirm).not.toBeChecked();
  await confirm.check();
  broken = true;
  await publish.uncheck();
  await expect(approve).toBeEnabled();
  await publish.check();
  await expect(page.getByRole("button",{name:"Retry photo preview"})).toBeVisible();
  await expect(approve).toBeDisabled();
  await expect(confirm).toBeDisabled();
  broken = false;
  await page.getByRole("button",{name:"Retry photo preview"}).click();
  await expect(confirm).toBeEnabled();
  await expect(approve).toBeDisabled();
  await confirm.check();
  await expect(approve).toBeEnabled();
});

test("repair image changes clear approval without preventing private closure", async ({page}) => {
  await signIn(page, "verifier");
  const ticket = {...uiTickets[2],publication_reviewed:true};
  await page.route(reports, r => r.fulfill({json:{data:[]}}));
  await page.route(tickets, r => r.fulfill({json:{data:[ticket]}}));
  await page.route("**/api/tickets/"+ticket.id, r => r.fulfill({json:{data:{...uiTicketDetails[ticket.id],ticket}}}));
  const webp = await image();
  await page.route("**/api/media/preview", r => r.fulfill({contentType:"image/webp",body:webp}));
  await page.goto("/authority/verifier");
  await page.getByRole("button",{name:/Proof pending/}).click();
  const include = page.getByLabel("Include reviewed public photo");
  const approve = page.getByRole("button",{name:/Accept proof/});
  await include.check();
  await page.getByLabel(/I reviewed this copy/).check();
  await expect(approve).toBeEnabled();
  await page.getByRole("button",{name:"Add mask by keyboard"}).click();
  await expect(approve).toBeDisabled();
  await include.uncheck();
  await expect(approve).toBeEnabled();
});

test("catalog and pagination failures preserve scoped rows and allow focused retry", async ({page}) => {
  await signIn(page, "citizen");
  let lookups = 0, lists = 0, appends = 0;
  await page.route("**/api/catalog", r => r.fulfill(++lookups === 1 ? unavailable : {json:{data:uiCatalog}}));
  await page.route(tickets, r => r.fulfill({json:{data:[uiTickets[0]]}}));
  await page.route(reports, r => {
    if (new URL(r.request().url()).searchParams.has("cursor")) {
      return r.fulfill(++appends === 1 ? unavailable :
        {json:{data:[uiReports[0],{...uiReports[2],approved_category:"drain"}]}});
    }
    lists++;
    return r.fulfill({headers:{"X-Next-Cursor":"next"},json:{data:[uiReports[0]]}});
  });
  await page.goto("/citizen");
  await expect(page.getByText("Department unavailable",{exact:true})).toBeVisible();
  await expect(page.getByText(uiReports[0].description)).toBeVisible();
  await page.getByRole("button",{name:"Retry department lookup"}).click();
  await expect(page.getByText("Demo Roads",{exact:true})).toBeVisible();
  expect(lists).toBe(1);
  await page.getByLabel("Order records").selectOption("oldest");
  await page.getByRole("button",{name:"Load more"}).click();
  await expect(page.getByText(/Could not load more records/)).toBeVisible();
  await expect(page.getByText(uiReports[0].description)).toBeVisible();
  await page.getByRole("button",{name:"Retry loading more"}).click();
  await expect(page.getByText(/Submitted as Pothole/)).toBeVisible();
  await expect(page.getByRole("heading",{name:"Blocked drain"})).toBeVisible();
  await expect(page.getByText(uiReports[0].description)).toHaveCount(1);
  expect(appends).toBe(2);
  expect(lookups).toBe(2);
});

test("staff proof survives progress, refresh and ticket switches without crossing assignments", async ({page}) => {
  await signIn(page, "staff");
  const first = {...uiTickets[4], acknowledged_at:"2026-12-21T11:00:00Z"};
  const second = {...first, id:uiTickets[0].id};
  await page.route(tickets, r => r.fulfill({json:{data:[first,second]}}));
  for (const ticket of [first,second]) {
    await page.route("**/api/tickets/"+ticket.id, r => r.fulfill(unavailable));
  }
  await page.route("**/api/tickets/"+first.id+"/work", r => r.fulfill({json:{data:first}}));
  let uploads = 0;
  await page.route("**/api/media", r => {
    uploads++;
    return r.fulfill({json:{data:{id:mediaId}}});
  });
  const attempts: unknown[] = [];
  await page.route("**/api/tickets/"+first.id+"/proof", r => {
    attempts.push(r.request().postDataJSON());
    return r.fulfill(unavailable);
  });
  await page.goto("/authority/staff");
  await expect(page.getByText("Acknowledged late")).toBeVisible();
  const file = page.getByLabel("After-repair photo (required)");
  await file.setInputFiles({name:"repair.webp",mimeType:"image/webp",buffer:await image()});
  const preview = page.getByAltText("Selected photo preview");
  await expect(preview).toBeVisible();
  const description = page.getByLabel("Repair description");
  await description.fill("Ticket A repair");
  const submit = page.getByRole("button",{name:/Upload & submit proof/});
  await submit.click();
  await expect.poll(() => attempts.length).toBe(1);
  await file.setInputFiles({name:"bad.jpg",mimeType:"image/jpeg",buffer:Buffer.from("bad")});
  await expect(page.getByText(/previous photo is still attached/)).toBeVisible();
  await page.getByLabel("Action note / field update").fill("Progress logged");
  await page.getByRole("button",{name:"Post update"}).click();
  await expect(page.getByText(/Updated ticket status/)).toBeVisible();
  await expect(preview).toBeVisible();
  const rows = page.getByRole("list",{name:"Visible tickets"}).getByRole("button");
  await rows.nth(1).click();
  await expect(description).toHaveValue("");
  await expect(preview).toHaveCount(0);
  await rows.first().click();
  await page.getByRole("button",{name:"Refresh",exact:true}).click();
  await expect(description).toHaveValue("Ticket A repair");
  await expect(preview).toBeVisible();
  await submit.click();
  await expect.poll(() => attempts.length).toBe(2);
  expect(attempts[0]).toEqual(attempts[1]);
  expect(uploads).toBe(1);
});

test("admin editors lock pending saves and only offer the selected city's wards", async ({page}) => {
  await signIn(page,"admin");
  await page.route("**/api/public/service-areas", r => r.fulfill({json:{data:sampleServiceAreas}}));
  await page.route("**/api/catalog", r => r.fulfill({json:{data:{...uiCatalog,wards:[
    {city:"durgapur",ward:"north"},{city:"bardhaman",ward:"south"},
  ]}}}));
  await page.route(tickets, r => r.fulfill({json:{data:[]}}));
  const saved = Promise.withResolvers<void>();
  await page.route("**/api/admin/departments",async r => {
    await saved.promise;
    await r.fulfill({json:{data:uiCatalog.departments[0]}});
  });
  await page.goto("/authority/admin");
  await page.getByRole("button",{name:"Departments & deadlines"}).click();
  const department = page.getByLabel("Department to edit");
  await department.selectOption(uiCatalog.departments[0].id);
  await page.getByRole("button",{name:"Save department"}).click();
  await expect(department).toBeDisabled();
  await expect(page.getByLabel("Department name")).toBeDisabled();
  await expect(page.getByLabel("Ack hrs")).toBeDisabled();
  saved.resolve();
  await expect(page.getByText("Department saved.")).toBeVisible();
  await page.getByRole("button",{name:"Routing rules", exact:true}).click();
  const ward = page.locator("#rule-ward");
  await ward.selectOption("north");
  await page.locator("#rule-city").selectOption("bardhaman");
  await expect(ward).toHaveValue("");
  await expect(ward.locator("option[value=north]")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Save routing rule"})).toBeDisabled();
  await ward.selectOption("south");
  await expect(page.getByRole("button",{name:"Save routing rule"})).toBeEnabled();
});
