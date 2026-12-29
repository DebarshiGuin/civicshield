import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { sampleServiceAreas, uiReports, uiTicketDetails, uiTickets } from "../fixtures/ui";
import { signIn } from "./sign-in";

const media = "91000000-0000-4000-8000-000000000001";

test("freeze the reviewed report, preserve a failed retake and reset evidence and GPS between reports", async ({page}) => {
  await signIn(page,"citizen");
  await page.route("https://tile.openstreetmap.org/**", r=>r.abort());
  await page.route("**/api/public/service-areas", r=>r.fulfill({json:{data:sampleServiceAreas}}));
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({latitude:23.52,longitude:87.31,accuracy:450});
  const pending = Promise.withResolvers<void>();
  let uploads=0;
  await page.route("**/api/media",async r=>{
    uploads++;
    await pending.promise;
    await r.fulfill({json:{data:{id:media}}});
  });
  const attempts: unknown[]=[];
  await page.route("**/api/reports",r=>{
    attempts.push(r.request().postDataJSON());
    return attempts.length===1
      ? r.fulfill({status:503,json:{error:{code:"UNAVAILABLE",message:"Connection interrupted"}}})
      : r.fulfill({json:{data:uiReports[1]}});
  });
  await page.goto("/citizen/report");
  await page.locator("#report-city").selectOption("durgapur");
  await page.locator("#report-category").selectOption("pothole");
  await page.locator("#report-description").fill("Crack in the road");
  await page.getByRole("button",{name:"Use GPS location"}).click();
  await expect(page.getByText(/Low GPS accuracy/)).toBeVisible();
  await page.getByText(/Advanced location/).click();
  const file={name:"road.jpg",mimeType:"image/jpeg",buffer:await sharp({
    create:{width:60,height:50,channels:3,background:"red"},
  }).jpeg().toBuffer()};
  const select=page.locator("#report-photo");
  const preview=page.getByAltText("Selected photo preview");
  await select.setInputFiles(file);
  await expect(preview).toHaveJSProperty("naturalWidth",60);
  const submit=page.getByRole("button",{name:"Submit report"});
  await submit.click();
  await expect(page.locator("form fieldset[inert]").first()).toBeAttached();
  await expect(page.locator('span.sr-only[role=status]').filter({hasText:"Uploading photo"})).toHaveCount(1);
  for(const id of ["report-city","report-category","report-description","loc-lat","loc-lng","report-photo","report-photo-camera"])
    await expect(page.locator("#"+id)).toBeDisabled();
  pending.resolve();
  await expect(page.getByText("Connection interrupted")).toBeVisible();
  await page.locator("#report-photo-camera").setInputFiles({...file,buffer:Buffer.from("invalid")});
  await expect(page.getByText(/Cannot read this photo/)).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth",60);
  await submit.click();
  await expect(page.getByText("Report submitted",{exact:true})).toBeVisible();
  expect(uploads).toBe(1);
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toMatchObject({photo_id:media,description:"Crack in the road",category:"pothole"});
  expect(attempts[1]).toEqual(attempts[0]);
  await expect(page.getByText(/Low GPS accuracy|GPS fix captured/)).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  await select.setInputFiles(file);
  await expect(preview).toHaveJSProperty("naturalHeight",50);
});

test("completed late is historical and a broken photo request is distinct from expiry",async({page})=>{
  await signIn(page,"citizen");
  const identity=(await (await page.request.get("/api/me")).json()).data;
  const ticket={...uiTickets[3],ack_due_at:"2026-12-10T10:00:00Z",resolve_due_at:"2026-12-12T09:00:00Z"};
  const detail=uiTicketDetails[ticket.id];
  const report={...detail.report,citizen_id:identity.id,photo_id:media};
  await page.route("**/api/tickets/"+ticket.id,r=>r.fulfill({json:{data:{...detail,ticket,report}}}));
  let expiry=60_000;
  await page.route("**/api/media/"+media,r=>r.fulfill({json:{data:{
    url:new URL("/missing-photo.jpg",page.url()).href,expires_at:new Date(Date.now()+expiry).toISOString(),
  }}}));
  await page.route("**/missing-photo.jpg",r=>r.abort());
  await page.goto("/citizen/tickets/"+ticket.id);
  await expect(page.getByText("Closed late")).toBeVisible();
  await expect(page.getByText("Acknowledged late")).toBeVisible();
  await expect(page.getByText("Overdue",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Load photo",exact:true}).click();
  await expect(page.getByText("Photo could not load")).toBeVisible();
  await expect(page.getByText("Photo link expired")).toHaveCount(0);
  expiry=-100;
  await page.getByRole("button",{name:"Refresh link",exact:true}).click();
  await expect(page.getByText("Photo link expired")).toBeVisible();
});

test("stale profile and preferences tabs save only their own fields",async({page})=>{
  await signIn(page,"citizen");
  const pref=await page.context().newPage();
  const initial=(await (await page.request.get("/api/profile")).json()).data;
  const headers={"X-Civic-Actor":media};
  expect((await page.request.get("/api/profile",{headers})).status()).toBe(403);
  expect((await page.request.get("/api/reports",{headers})).status()).toBe(403);
  const city=initial.city==="durgapur"?"bardhaman":"durgapur";
  try {
    await Promise.all([page.goto("/citizen/profile"),pref.goto("/citizen/preferences")]);
    await page.getByLabel("Display name").fill("Local Resident");
    await pref.getByLabel("Preferred city").selectOption(city);
    await Promise.all([page,pref].map(tab=>tab.getByRole("button",{name:"Save changes"}).click()));
    await expect(pref.getByText("Preferences saved.")).toBeVisible();
    await expect(page.getByText("Profile saved.")).toBeVisible();
    expect((await (await page.request.get("/api/profile")).json()).data).toMatchObject({city,name:"Local Resident"});
  } finally {
    const {name,appearance,city}=initial;
    const reset=await page.request.patch("/api/profile",{data:{name,appearance,city},headers:{Origin:new URL(page.url()).origin}});
    expect(reset.ok()).toBeTruthy();
    await pref.close();
  }
});
