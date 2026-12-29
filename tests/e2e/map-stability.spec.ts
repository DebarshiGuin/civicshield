import { expect, test, type Page } from "@playwright/test";
import { samplePublicHazards, sampleServiceAreas } from "../fixtures/ui";

const [first, second] = samplePublicHazards;
const offline = {status: 503, json: {error: {code: "UNAVAILABLE", message: "Offline"}}};
const cityKey = "civicshield:selected-city";
const zoomKey = "civicshield.zoom.durgapur";

test.beforeEach(async ({page}) => {
  await page.route("https://tile.openstreetmap.org/**", route => route.abort());
  await page.route("**/api/me", route => route.fulfill({
    status: 401, json: {error: {code: "UNAUTHENTICATED", message: "Sign in required"}},
  }));
  await page.route("**/api/public/service-areas", route =>
    route.fulfill({json: {data: sampleServiceAreas}}));
});

const detail = (item: typeof first) => ({
  ...item, summary: "Reviewed " + item.category, precision: "exact", ward: null,
  department: null, photo: false, repair: false, resolve_due_at: null, closed_at: null,
});

function visibility(page: Page, hidden: boolean) {
  return page.evaluate((value) => {
    Object.defineProperty(document, "hidden", {configurable:true, value});
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("a hidden or restored tab never shows the old public pin, badge or summary on a failed refresh", async ({page}) => {
  let available = true;
  await page.route("**/api/public/hazards**", route => {
    if (!available) return route.fulfill(offline);
    const data = route.request().url().endsWith(first.id)
      ? detail(first) : {items:[first], next_cursor:null};
    return route.fulfill({json:{data}});
  });
  await page.goto("/");
  const marker = page.getByRole("button", {name:/Pothole —/});
  await marker.press("Enter");
  await expect(page.getByText("Reviewed pothole")).toBeVisible();
  available = false;
  await visibility(page, true);
  await expect(marker).toHaveCount(0);
  await expect(page.getByLabel("Hazard detail")).toHaveCount(0);
  await visibility(page, false);
  await expect(page.getByText("Offline", {exact:true})).toBeVisible();
  await expect(page.getByRole("list",{name:"Visible hazards"})).toHaveCount(0);
  await expect(marker).toHaveCount(0);

  available = true;
  await page.goto("/hazards/" + first.id);
  await expect(page.getByText("Reviewed pothole")).toBeVisible();
  available = false;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted:true})));
  await expect(page.getByText(/Public details unavailable/)).toBeVisible();
  await expect(page.getByText("Reviewed pothole")).toHaveCount(0);
});

test("a late public response cannot restore a withdrawn marker", async ({page}) => {
  const pending = Promise.withResolvers<void>();
  let requests = 0;
  await page.route("**/api/public/hazards?**", async route => {
    const delayed = ++requests === 1;
    if (delayed) await pending.promise;
    await route.fulfill({json:{data:{items:delayed ? [first] : [], next_cursor:null}}});
  });
  await page.goto("/");
  await expect.poll(() => requests).toBe(1);
  await visibility(page, true);
  await visibility(page, false);
  await expect(page.getByText(/No published hazards match/)).toBeVisible();
  pending.resolve();
  await expect(page.locator(".leaflet-overlay-pane [role=button]")).toHaveCount(0);
});

test("map retries the failed cursor without hiding or duplicating earlier results", async ({page}) => {
  let retries = 0;
  await page.route("**/api/public/hazards?**", route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    if (cursor && ++retries === 1) return route.fulfill(offline);
    return route.fulfill({json:{data:cursor
      ? {items:[first,second], next_cursor:null} : {items:[first], next_cursor:"next"}}});
  });
  await page.goto("/");
  await page.getByRole("button",{name:"Load more"}).click();
  await expect(page.getByText("Offline", {exact:true})).toBeVisible();
  const rows = page.getByRole("list",{name:"Visible hazards"}).getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole("button", {name:/Pothole —/})).toBeVisible();
  await page.getByRole("button",{name:"Retry",exact:true}).click();
  await expect(rows).toHaveCount(2);
  expect(retries).toBe(2);
  await expect(page.getByText("Offline", {exact:true})).toHaveCount(0);
});

test("a failed service-area lookup preserves the saved city across retry", async ({page}) => {
  let fail = true;
  await page.addInitScript(key => sessionStorage.setItem(key,"bardhaman"),cityKey);
  await page.route("**/api/public/service-areas", route => fail
    ? route.fulfill(offline) : route.fulfill({json:{data:sampleServiceAreas}}));
  await page.route("**/api/public/hazards?**", route =>
    route.fulfill({json:{data:{items:[],next_cursor:null}}}));
  await page.goto("/");
  await expect(page.getByText("Offline", {exact:true})).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), cityKey)).toBe("bardhaman");
  fail = false;
  await page.getByRole("button",{name:"Retry",exact:true}).click();
  await expect(page.getByLabel("City",{exact:true})).toHaveValue("bardhaman");
});

test("a manual search supersedes pending GPS and shows a distinct temporary point", async ({page}) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (success, error) => {
      Object.assign(window, {finishGps: () => {
        success({coords:{latitude:23.233,longitude:87.862,accuracy:10}} as GeolocationPosition);
        error?.({code:3} as GeolocationPositionError);
      }});
    };
  });
  await page.route("**/api/public/hazards?**", route =>
    route.fulfill({json:{data:{items:[],next_cursor:null}}}));
  await page.goto("/");
  const gps = page.getByRole("button",{name:"Use my location"});
  await expect(page.getByText("Locating…")).toBeVisible();
  await page.getByText("Map key",{exact:true}).click();
  await page.getByLabel("Find coordinates").fill("23.52,87.31");
  await page.getByRole("button",{name:"Go to pin"}).click();
  await expect(gps).toBeEnabled();
  await page.evaluate(() => Reflect.get(window,"finishGps")());
  await expect(page.getByText("Searched coordinates")).toBeVisible();
  await expect(page.getByLabel("City",{exact:true})).toHaveValue("durgapur");
  await gps.click();
  await expect(gps).toBeDisabled();
  await page.getByRole("button",{name:"Recenter on Durgapur"}).click();
  await expect(page.getByText("Searched coordinates")).toHaveCount(0);
  await expect(gps).toBeEnabled();
});

test("zoom and independently validated detail survive recentering on row 101", async ({page}) => {
  const dense = Array.from({length:100}, (_,i) => ({
    ...first, id:"40000000-0000-4000-8000-" + String(100+i).padStart(12,"0"),
  }));
  const last = {...second, latitude:23.5205,longitude:87.3121};
  let detailRequests = 0;
  await page.route("**/api/public/hazards**", route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(last.id)) {
      detailRequests++;
      return route.fulfill({json:{data:detail(last)}});
    }
    return route.fulfill({json:{data:url.searchParams.has("cursor")
      ? {items:[last], next_cursor:null} : {items:dense, next_cursor:"next"}}});
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  const zoom = () => page.evaluate(key => sessionStorage.getItem(key),zoomKey);
  await expect.poll(zoom).toBe("13");
  for (let i=0; i<4; i++) await page.locator(".leaflet-control-zoom-in").click();
  await expect.poll(zoom).toBe("17");
  await page.getByRole("button",{name:"Load more"}).click();
  await page.getByRole("list",{name:"Visible hazards"}).getByText(/Drain/i).click();
  await expect.poll(() => detailRequests).toBeGreaterThan(1);
  await expect(page.getByText("Reviewed drain")).toBeVisible();
  expect(await zoom()).toBe("17");
});

test("coincident pins cycle with Enter, Space and pointer without replacing the focused marker", async ({page}) => {
  const items = [first, {...second, latitude:first.latitude,longitude:first.longitude}];
  await page.addInitScript(([city,zoom]) => {
    sessionStorage.setItem(city, "durgapur");
    sessionStorage.setItem(zoom, "18");
    sessionStorage.setItem("civicshield.region.durgapur","[23.521,87.313]");
  }, [cityKey,zoomKey]);
  await page.route("**/api/public/hazards**", route => {
    const selected = items.find(item => route.request().url().endsWith(item.id));
    return route.fulfill({json:{data:selected ? detail(selected) : {items,next_cursor:null}}});
  });
  await page.goto("/");
  const marker = page.getByRole("button",{name:/2 loaded hazards. Select next/});
  await marker.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Reviewed pothole")).toBeVisible();
  await expect(marker).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByText("Reviewed drain")).toBeVisible();
  await expect(marker).toBeFocused();
  await marker.click();
  await expect(page.getByText("Reviewed pothole")).toBeVisible();
  await expect(marker).toBeFocused();
});

for (const mode of ["reduce","no-preference"] as const) {
  test("interrupted menus restore focus and respect motion preference: "+mode,async({page})=>{
    await page.emulateMedia({reducedMotion:mode});
    await page.route("**/api/public/hazards**", r=>r.fulfill({json:{data:{items:[],next_cursor:null}}}));
    await page.addInitScript(()=>{
      document.addEventListener("transitionrun", event=>{
        if(event.propertyName==="opacity" && event.target instanceof HTMLElement &&
          event.target.matches("header .menu-surface, header dialog"))
          document.documentElement.dataset.moved="yes";
      });
    });
    await page.goto("/");
    for(const width of [1440,768,390]){
      await page.setViewportSize({width,height:820});
      const trigger=page.getByRole("button",{name:width>=1024?/Appearance/:"Open menu"});
      await trigger.press("Enter");
      await expect(page.getByRole("radio",{name:"System"})).toBeVisible();
      if(mode==="no-preference") {
        const surface=page.locator(width>=1024?"header .menu-surface:not([hidden])":"header dialog[open]");
        await expect(surface).toHaveCSS("transition-duration",width>=1024?/^0\.17s/:/^0\.22s/);
        await expect(page.locator("html")).toHaveAttribute("data-moved","yes");
      }
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.press("Enter");
      await expect(page.getByRole("radio",{name:"System"})).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      if(mode==="reduce") await expect(page.locator("html")).not.toHaveAttribute("data-moved","yes");
    }
  });
}
