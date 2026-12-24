import { expect, test, type Page } from "@playwright/test";
import {
  samplePublicHazards,
  sampleServiceAreas,
} from "../fixtures/ui";

const unauth = {
  status: 401,
  json: { error: { code: "UNAUTHENTICATED", message: "Sign in required" } },
};

async function mockPublicApis(page: Page) {
  const hazardRequests: string[] = [];
  await page.route("https://*.tile.openstreetmap.org/**", (r) => r.abort());
  await page.route("**/api/public/service-areas", (r) =>
    r.fulfill({ json: { data: sampleServiceAreas } })
  );
  await page.route("**/api/public/hazards**", (r) => {
    const url = new URL(r.request().url());
    hazardRequests.push(url.toString());
    const city = url.searchParams.get("city");
    const category = url.searchParams.get("category");
    const status = url.searchParams.get("status");
    const cursor = url.searchParams.get("cursor");
    const items = samplePublicHazards.filter(
      (h) =>
        (!city || h.city === city) &&
        (!category || h.category === category) &&
        (!status || h.status === status)
    );
    if (cursor === "page-2") {
      return r.fulfill({
        json: {
          data: {
            items: [
              {
                ...samplePublicHazards[0],
                id: "40000000-0000-4000-8000-000000000099",
                category: "manhole",
              },
            ],
            next_cursor: null,
          },
        },
      });
    }
    return r.fulfill({
      json: {
        data: {
          items,
          next_cursor: city === "durgapur" && !category && !status ? "page-2" : null,
        },
      },
    });
  });
  return hazardRequests;
}

test.describe("v0.2 public map, Google login, and responsiveness", () => {
  test("public map loads before login, supports filters, pagination, and city switch", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    const requests = await mockPublicApis(page);

    await page.goto("/");
    await expect(
      page.getByRole("region", { name: "Civic hazard map" })
    ).toBeVisible();
    const list = page.getByRole("list", { name: "Visible hazards" });
    await expect(list.getByText("Pothole")).toBeVisible();
    await expect(list.getByText("Drain")).toBeVisible();
    // No authority links exposed publicly
    await expect(page.locator('a[href^="/authority"]')).toHaveCount(0);
    // No synthetic preview banner
    await expect(page.getByText(/Synthetic UI preview/i)).toHaveCount(0);

    // Load more pagination
    await page.getByRole("button", { name: "Load more" }).click();
    await expect(list.getByText("Manhole")).toBeVisible();

    // Filter by category
    await page.getByLabel("Category").selectOption("drain");
    await expect(list.getByText("Drain")).toBeVisible();
    await expect(list.getByText("Pothole")).toHaveCount(0);

    // Switch city
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page.getByLabel("City", { exact: true }).selectOption("bardhaman");
    await expect(list.getByText("Exposed wiring")).toBeVisible();

    expect(requests.length).toBeGreaterThanOrEqual(3);
  });

  test("handles geolocation denied state", async ({ page, context }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);
    await context.grantPermissions([]);
    await page.goto("/");
    await expect(
      page.getByText(/Location permission was denied|Location is unavailable/)
    ).toBeVisible();
  });

  test("handles geolocation allowed state", async ({ page }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (success) => {
        success({
          coords: { latitude: 23.233, longitude: 87.862, accuracy: 25 },
        } as GeolocationPosition);
      };
    });
    await page.goto("/");
    await expect(
      page.getByText("Map centered near your approximate location.")
    ).toBeVisible();
  });

  test("handles geolocation timeout state", async ({ page }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (_s, error) => {
        error?.({ code: 3, message: "Timeout" } as GeolocationPositionError);
      };
    });
    await page.goto("/");
    await expect(page.getByText(/timed out/i)).toBeVisible();
  });

  test("Google-only login shows cancellation state, no demo handles, and preserves next path", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);

    await page.goto("/");
    await page.getByRole("link", { name: "Report a hazard" }).first().click();
    await expect(page).toHaveURL(/\/login\?next=%2Fcitizen%2Freport/);
    await expect(
      page.getByRole("link", { name: "Continue with Google" })
    ).toHaveAttribute("href", "/api/auth/google?next=%2Fcitizen%2Freport");
    await expect(page.getByLabel("Access secret")).toHaveCount(0);
    await expect(page.getByText(/Quick-fill/i)).toHaveCount(0);

    await page.goto("/login?error=access_denied");
    await expect(page.getByText(/cancelled/i)).toBeVisible();
  });

  test("public hazards error state shows real error and retry without fake data", async ({
    page,
  }) => {
    await page.route("https://*.tile.openstreetmap.org/**", (r) => r.abort());
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await page.route("**/api/public/service-areas", (r) =>
      r.fulfill({ json: { data: sampleServiceAreas } })
    );
    let fail = true;
    await page.route("**/api/public/hazards**", (r) =>
      fail
        ? r.fulfill({
            status: 503,
            json: {
              error: { code: "UNAVAILABLE", message: "Spatial index offline" },
            },
          })
        : r.fulfill({
            json: {
              data: { items: [samplePublicHazards[0]], next_cursor: null },
            },
          })
    );

    await page.goto("/");
    await expect(page.getByText("Spatial index offline")).toBeVisible();
    await expect(page.getByRole("list", { name: "Visible hazards" })).toHaveCount(0);
    fail = false;
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(
      page.getByRole("list", { name: "Visible hazards" }).getByText("Pothole")
    ).toBeVisible();
  });

  test("guest cannot open a workspace via legacy preview or an intercepted identity", async ({page}) => {
    await page.route("**/api/me", r => r.fulfill(unauth));
    for (const path of ["/citizen/report","/authority","/authority/admin"]) {
      await page.goto(path+"?preview=1");
      await expect(page).toHaveURL("/login?next="+encodeURIComponent(path));
    }
  });

  test("mobile, tablet, and desktop layouts have no horizontal overflow or nested buttons", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    for (const vp of [
      { width: 375, height: 812, name: "mobile" },
      { width: 768, height: 1024, name: "tablet" },
      { width: 1280, height: 800, name: "desktop" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await expect(
        page.getByRole("region", { name: "Civic hazard map" })
      ).toBeVisible();
      await expect(page.locator(".leaflet-container")).toBeVisible();
      await expect(page.getByRole("button",{name:/Pothole —/}).first()).toBeAttached();
      await page.locator(".leaflet-control-zoom-in").click({trial:true});
      await page.screenshot({path:test.info().outputPath(vp.name+".png"),animations:"disabled"});
      if (vp.width < 1024) {
        await page.getByRole("button",{name:/Hazards \(/}).click();
        await expect(page.getByRole("list",{name:"Visible hazards"})).toBeVisible();
        await page.screenshot({path:test.info().outputPath(vp.name+"-drawer.png"),animations:"disabled"});
      }
      await expect(page.locator("button button")).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        vp.name
      ).toBeLessThanOrEqual(vp.width + 1);
    }
    expect(errors).toEqual([]);
  });
});

test("shows loading and empty results when the filtered map is empty", async ({page}) => {
  await mockPublicApis(page);
  await page.route("**/api/me", r=>r.fulfill(unauth));
  const release = Promise.withResolvers<void>();
  await page.route("**/api/public/hazards**",async r=>{
    await release.promise;
    await r.fulfill({json:{data:{items:[],next_cursor:null}}});
  });
  await page.goto("/");
  await expect(page.getByText(/Loading public hazards/)).toBeVisible();
  release.resolve();
  await expect(page.getByText(/No published hazards match/)).toBeVisible();
  const filter = page.waitForRequest(r=>new URL(r.url()).searchParams.get("status")==="closed");
  await page.getByLabel("Status",{exact:true}).selectOption("closed");
  await filter;
  await expect(page.getByText(/No published hazards match/)).toBeVisible();
});

test("unsafe login return paths never reach the OAuth URL", async ({page})=>{
  await page.route("**/api/me",r=>r.fulfill(unauth));
  for(const value of ["/citizen/../admin","//example.org","/authority/admin?preview=1"]) {
    await page.goto("/login?next="+encodeURIComponent(value));
    await expect(page.getByRole("link",{name:"Continue with Google"}))
      .toHaveAttribute("href","/api/auth/google?next=%2Fcitizen");
  }
});
