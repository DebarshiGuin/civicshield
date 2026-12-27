import { expect, test, type Page } from "@playwright/test";
import {
  samplePublicHazards,
  sampleServiceAreas,
} from "../fixtures/ui";

const unauth = {
  status: 401,
  json: { error: { code: "UNAUTHENTICATED", message: "Sign in required" } },
};

async function mockPublicApis(
  page: Page,
  areas = sampleServiceAreas
) {
  const hazardRequests: string[] = [];
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await page.route("**/api/public/service-areas", (r) =>
    r.fulfill({ json: { data: areas } })
  );
  await page.route("**/api/public/hazards**", (r) => {
    const url = new URL(r.request().url());
    hazardRequests.push(url.toString());
    const city = url.searchParams.get("city");
    const category = url.searchParams.get("category");
    const status = url.searchParams.get("status");
    const cursor = url.searchParams.get("cursor");
    if (areas.some(area => area.slug === city && !area.reporting_enabled)) {
      return r.fulfill({json:{data:{items:[],next_cursor:null}}});
    }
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
          next_cursor:
            city === "durgapur" && !category && !status ? "page-2" : null,
        },
      },
    });
  });
  return hazardRequests;
}

test.describe("v0.2 public map, Google login, and responsiveness", () => {
  test("public map loads before login, displays Burdwan label with bardhaman API slug, supports filters and pagination", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    const requests = await mockPublicApis(page);

    await page.goto("/");
    await expect(page).toHaveTitle("CivicShield");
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

    // Switch city to Burdwan (API query keeps bardhaman)
    await page.getByRole("button", { name: "Clear filters" }).click();
    const burdwanReq = page.waitForRequest(
      (r) =>
        r.url().includes("/api/public/hazards") &&
        new URL(r.url()).searchParams.get("city") === "bardhaman"
    );
    await page.getByLabel("City", { exact: true }).selectOption("bardhaman");
    await burdwanReq;
    await expect(list.getByText("Exposed electrical wiring")).toBeVisible();
    await expect(list.getByText("Burdwan")).toBeVisible();
    await expect(page.getByText(/Bardhaman/i)).toHaveCount(0);

    expect(requests.length).toBeGreaterThanOrEqual(3);
  });

  test("consistent disabled reporting state across header and map", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page, [
      { ...sampleServiceAreas[0], reporting_enabled: true },
      { ...sampleServiceAreas[1], reporting_enabled: false },
    ]);

    await page.goto("/");
    await page.getByLabel("City", { exact: true }).selectOption("bardhaman");

    await expect(
      page.getByText(/New hazard reporting is currently disabled for Burdwan/i)
    ).toBeVisible();
    await expect(
      page.locator("header").getByRole("button", { name: /Reporting paused/i })
    ).toBeDisabled();
    await expect(
      page.locator("aside").getByRole("button", { name: /Reporting paused/i })
    ).toBeDisabled();
  });

  test("coverage refresh removes stale hazards and restores reporting only when enabled", async ({ page }) => {
    await page.route("**/api/me", r => r.fulfill(unauth));
    const areas = sampleServiceAreas.map(area => ({ ...area }));
    await mockPublicApis(page, areas);
    await page.goto("/");
    const markers = page.locator(".leaflet-overlay-pane [role=button]");
    const results = page.getByRole("list", { name: "Visible hazards" });
    await expect(results).toBeVisible();
    await expect(markers.first()).toBeVisible();
    await expect(page.locator(".hazard-symbol").first()).toHaveAccessibleName(/.+/);
    for (const area of areas) area.reporting_enabled = false;
    const refresh = page.getByRole("button", { name: "Refresh hazards" });
    await refresh.click();
    await expect(page.getByText(/reporting is currently disabled for Durgapur/i)).toBeVisible();
    await expect(page.getByText(/choose another enabled city/i)).toHaveCount(0);
    await expect(results).toHaveCount(0);
    await expect(markers).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Report a hazard" })).toHaveCount(0);
    areas[0].reporting_enabled = true;
    await refresh.click();
    await expect(results).toBeVisible();
    await expect(page.locator("aside").getByRole("link", { name: "Report a hazard" })).toBeVisible();
  });

  test("service-area fetch failure shows retry and disables reporting CTA", async ({
    page,
  }) => {
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await page.route("**/api/public/hazards**", (r) =>
      r.fulfill({ json: { data: { items: [], next_cursor: null } } })
    );
    await page.route("**/api/public/service-areas", (r) =>
      r.fulfill({
        status: 503,
        json: { error: { code: "UNAVAILABLE", message: "Areas offline" } },
      })
    );

    await page.goto("/");
    await expect(page.getByText("Areas offline")).toBeVisible();
    await expect(
      page.locator("header").getByRole("button", { name: /Reporting unavailable/i })
    ).toBeDisabled();
    await expect(
      page.locator("aside").getByRole("button", { name: /Reporting unavailable/i })
    ).toBeDisabled();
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
    await expect(page).toHaveTitle("Sign in — CivicShield");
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
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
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
    await expect(
      page.getByRole("list", { name: "Visible hazards" })
    ).toHaveCount(0);
    fail = false;
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(
      page.getByRole("list", { name: "Visible hazards" }).getByText("Pothole")
    ).toBeVisible();
  });

  test("guest cannot open a workspace via legacy preview or an intercepted identity", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    for (const path of ["/citizen/report", "/authority", "/authority/admin"]) {
      await page.goto(path + "?preview=1");
      await expect(page).toHaveURL("/login?next=" + encodeURIComponent(path));
    }
  });

  test("favicon loads cleanly in a fresh browser context", async ({
    page,
    request,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);
    await page.goto("/");
    const iconHref = await page
      .locator('link[rel="icon"]')
      .first()
      .getAttribute("href");
    expect(iconHref).toBeTruthy();
    const res = await request.get(iconHref!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/svg+xml");
  });

  test("theme follows System changes, persists Light/Dark across cold reloads, and preserves map state", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);

    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", msg => {
      if (/hydrat|Minified React error/i.test(msg.text())) errors.push(msg.text());
    });
    await page.addInitScript(() => {
      // Sample the first rendering opportunity with visible body content.
      requestAnimationFrame(function sample() {
        if (!document.body?.firstElementChild) return requestAnimationFrame(sample);
        Object.assign(window, { firstTheme: document.documentElement.dataset.theme ?? "unset" });
      });
    });
    const firstTheme = () => page.evaluate(() => Reflect.get(window, "firstTheme"));
    // System mode follows OS light -> dark live
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Change filter & city, then explicitly pick Light via keyboard radio
    await page.getByLabel("City", { exact: true }).selectOption("bardhaman");
    await page.getByLabel("Category").selectOption("wiring");
    await page.getByRole("button", {name: /Appearance/}).press("Enter");
    const themeGroup = page.locator("fieldset:visible").first();
    const lightRadio = themeGroup.getByRole("radio", { name: "Light" });
    await lightRadio.focus();
    await page.keyboard.press("Space");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByLabel("City", { exact: true })).toHaveValue(
      "bardhaman"
    );
    await expect(page.getByLabel("Category")).toHaveValue("wiring");

    // Cold reload with OS still dark keeps explicit Light override before first paint
    await page.reload();
    await expect.poll(firstTheme).toBe("light");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "light");

    // Switch back to Dark while OS is light and verify persistence across reload
    await page.emulateMedia({ colorScheme: "light" });
    await page.getByRole("button", {name: /Appearance/}).click();
    await page
      .locator("fieldset:visible")
      .first()
      .getByRole("radio", { name: "Dark" })
      .check({ force: true });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "dark");
    await expect.poll(firstTheme).toBe("dark");
    const tileFilter = await page
      .locator(".leaflet-tile-pane")
      .evaluate((el) => getComputedStyle(el).filter);
    expect(tileFilter).toBe("invert(1) hue-rotate(180deg) brightness(1.12) contrast(0.88) saturate(0.44)");
    await expect(page.locator(".leaflet-control-zoom")).toHaveCSS("filter", "none");
    await expect(page.locator(".leaflet-container")).toHaveCSS("background-color", "rgb(28, 28, 31)");
    await expect(page.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
    await expect(page.locator(".leaflet-overlay-pane")).toHaveCSS("filter", "none");
    await expect(page.getByLabel("Category")).toHaveValue("wiring");
    await page.getByRole("button", {name: "Clear filters"}).click();
    await expect(page.getByLabel("City",{exact:true})).toHaveValue("bardhaman");
    await page.getByLabel("City",{exact:true}).selectOption("durgapur");
    const marker = page.getByRole("button", { name: /Pothole —/ }).first();
    await marker.focus();
    await expect(marker).toBeFocused();
    await page.keyboard.press("Enter");
    await page.goto("/login");
    await expect.poll(firstTheme).toBe("dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "dark");
    expect(errors).toEqual([]);
  });

  test("mobile navigation supports keyboard dismissal, guest links and a desktop resize", async ({page}) => {
    await page.setViewportSize({width: 360, height: 800});
    await page.route("**/api/me", r => r.fulfill(unauth));
    await mockPublicApis(page);
    await page.goto("/");
    await expect(page.locator(".leaflet-container")).toBeVisible();
    const header = page.getByRole("banner");
    const menu = header.getByRole("button", {name: "Open menu"});
    const drawer = page.getByRole("dialog", {name: "Navigation menu"});
    await menu.press("Enter");
    await expect(drawer.getByRole("button", {name: "Close navigation drawer"})).toBeFocused();
    await expect(drawer.getByRole("link", {name: "Public map"})).toHaveAttribute("aria-current", "page");
    await expect(drawer.getByRole("link", {name: "Sign in"})).toHaveAttribute("href", "/login");
    await expect(drawer.getByRole("link", {name: "Report a hazard"})).toHaveAttribute(
      "href", "/login?next=%2Fcitizen%2Freport"
    );
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.press("Space");
    await expect(drawer).toBeVisible();
    await page.setViewportSize({width: 1024, height: 768});
    await expect(drawer).toBeHidden();
    await expect(header.getByRole("link", {name: "Public map"})).toHaveAttribute("aria-current", "page");
    await header.getByRole("link", {name: "Sign in"}).click();
    await expect(page).toHaveURL("/login");
  });

  test("mobile city selection and map drawer retain filters on keyboard dismissal", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.route("**/api/me", r => r.fulfill(unauth));
    await mockPublicApis(page);
    await page.goto("/");
    const city = page.getByRole("combobox", {name: "Select city"});
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await city.selectOption("bardhaman");
    await page.getByRole("button", {name: "Recenter on Burdwan"}).click();
    const panel = page.getByRole("button", {name: /Hazards \(/});
    const drawer = page.getByRole("dialog", {name: "Published hazards"});
    await panel.press("Enter");
    await expect(drawer.getByRole("button", {name: "Collapse hazards panel"})).toBeFocused();
    await expect(drawer.getByRole("combobox", {name: "City", exact:true})).toHaveValue("bardhaman");
    await drawer.getByLabel("Category").selectOption("wiring");
    await expect(drawer.getByRole("list", {name:"Visible hazards"}).getByText("Exposed electrical wiring")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeFocused();
    await expect(city).toHaveValue("bardhaman");
    await panel.press("Enter");
    await expect(drawer.getByLabel("Category")).toHaveValue("wiring");
  });

  test("mobile, tablet, and desktop layouts have no horizontal overflow or nested buttons", async ({
    page,
  }) => {
    await page.route("**/api/me", (r) => r.fulfill(unauth));
    await mockPublicApis(page);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    for (const vp of [
      { width: 360, height: 800, name: "mobile-360" },
      { width: 375, height: 812, name: "mobile" },
      { width: 390, height: 844, name: "mobile-390" },
      { width: 768, height: 1024, name: "tablet" },
      { width: 1024, height: 768, name: "desktop-1024" },
      { width: 1280, height: 800, name: "desktop" },
      { width: 1440, height: 900, name: "desktop-1440" },
      { width: 1920, height: 1080, name: "desktop-1920" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await expect(
        page.getByRole("region", { name: "Civic hazard map" })
      ).toBeVisible();
      await expect(page.locator(".leaflet-container")).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Pothole —/ }).first()
      ).toBeAttached();
      await page.locator(".leaflet-control-zoom-in").click({ trial: true });
      await expect(page.getByRole("heading", {level: 1})).toHaveCount(1);
      const header = page.getByRole("banner");
      const logo = await header.getByRole("link", {name: /CivicShield/}).boundingBox();
      const right = vp.width < 1024 ? header.getByRole("button", {name:"Open menu"}) : header.getByRole("link", {name:"Sign in"});
      const edge = await right.boundingBox();
      expect(logo?.x).toBeLessThanOrEqual(40);
      expect(edge && edge.x + edge.width).toBeGreaterThanOrEqual(vp.width - 40);
      const city = page.getByRole("combobox", {name: vp.width < 1024 ? "Select city" : "City", exact:true});
      await expect(city).toHaveCSS("appearance", "none");
      expect(await city.evaluate(el => parseFloat(getComputedStyle(el).paddingRight))).toBeGreaterThanOrEqual(32);
      const map = await page.locator(".leaflet-container").boundingBox();
      expect(map?.height).toBeGreaterThan(vp.height * 0.7);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width + 1);
      await page.screenshot({
        path: test.info().outputPath(vp.name + ".png"),
        animations: "disabled",
      });
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(page.locator(".leaflet-tile-pane")).toHaveCSS("filter", "invert(1) hue-rotate(180deg) brightness(1.12) contrast(0.88) saturate(0.44)");
      await page.screenshot({path:test.info().outputPath(vp.name + "-dark.png"),animations:"disabled"});
      await page.emulateMedia({ colorScheme: "light" });
      await expect(page.locator(".leaflet-tile-pane")).toHaveCSS("filter", "none");
      if (vp.width < 1024) {
        const report = page.getByRole("link", { name: "Report a hazard" });
        await expect(report).toBeVisible();
        // At the default font size both mobile actions should occupy a single row.
        expect(await report.evaluate(el => el.getBoundingClientRect().height), vp.name).toBeLessThanOrEqual(48);
        await page.getByRole("button", { name: /Hazards \(/ }).click();
        await expect(
          page.getByRole("list", { name: "Visible hazards" })
        ).toBeVisible();
        await page.screenshot({
          path: test.info().outputPath(vp.name + "-drawer.png"),
          animations: "disabled",
        });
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

test("shows loading and empty results when the filtered map is empty", async ({
  page,
}) => {
  await mockPublicApis(page);
  await page.route("**/api/me", (r) => r.fulfill(unauth));
  const release = Promise.withResolvers<void>();
  await page.route("**/api/public/hazards**", async (r) => {
    await release.promise;
    await r.fulfill({ json: { data: { items: [], next_cursor: null } } });
  });
  await page.goto("/");
  await expect(page.getByText(/Loading public hazards/)).toBeVisible();
  release.resolve();
  await expect(page.getByText(/No published hazards match/)).toBeVisible();
  const filter = page.waitForRequest(
    (r) => new URL(r.url()).searchParams.get("status") === "closed"
  );
  await page.getByLabel("Status", { exact: true }).selectOption("closed");
  await filter;
  await expect(page.getByText(/No published hazards match/)).toBeVisible();
});

test("unsafe login return paths never reach the OAuth URL", async ({
  page,
}) => {
  await page.route("**/api/me", (r) => r.fulfill(unauth));
  for (const value of [
    "/citizen/../admin",
    "//example.org",
    "/authority/admin?preview=1",
  ]) {
    await page.goto("/login?next=" + encodeURIComponent(value));
    await expect(
      page.getByRole("link", { name: "Continue with Google" })
    ).toHaveAttribute("href", "/api/auth/google?next=%2F");
  }
});

test("appearance closes on Escape and outside click, and moves into mobile navigation", async ({page}) => {
  await page.route("**/api/me", r => r.fulfill(unauth));
  await mockPublicApis(page);
  await page.goto("/");
  const appearance = page.getByRole("button", {name: /Appearance/});
  await appearance.press("Enter");
  await expect(page.getByRole("radio", {name: "System"})).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", {name: "Light"})).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(appearance).toBeFocused();
  await appearance.click();
  await page.getByRole("heading", {name: "Public hazards"}).click();
  await expect(appearance).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({width: 360, height: 760});
  await expect(appearance).toBeHidden();
  await page.getByLabel("Open menu").click();
  await page.getByRole("radio", {name: "Dark"}).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the key describes loaded clusters and filter preferences survive a reload", async ({page}) => {
  await page.route("**/api/me", r => r.fulfill(unauth));
  await mockPublicApis(page);
  await page.goto("/");
  await page.getByRole("button", {name: "Load more"}).click();
  await expect(page.getByRole("button", {name: "2 loaded hazards. Zoom in"})).toBeVisible();
  await page.getByText("Map key", {exact: true}).click();
  await expect(page.getByText(/Numbers count loaded hazards/)).toBeVisible();
  await page.getByLabel("Category").selectOption("drain");
  await page.reload();
  await expect(page.getByLabel("Category")).toHaveValue("drain");
  await page.getByRole("button",{name:"Clear filters"}).click();
  await expect(page.getByLabel("Category")).toHaveValue("");
});

test("standalone manifest points to real install and maskable icons", async ({page, request}) => {
  await page.route("**/api/me", r => r.fulfill(unauth));
  await mockPublicApis(page);
  await page.goto("/");
  const manifest = await request.get((await page.locator('link[rel="manifest"]').getAttribute("href"))!);
  expect(await manifest.json()).toMatchObject({display:"standalone", start_url:"/", scope:"/"});
  const {icons} = await manifest.json();
  expect(icons).toEqual(expect.arrayContaining([
    expect.objectContaining({sizes:"192x192"}), expect.objectContaining({sizes:"512x512", purpose:"maskable"})
  ]));
  for (const icon of icons) {
    const size = await page.evaluate(async src => {
      const image = new Image();
      image.src = String(src);
      await image.decode();
      return image.naturalWidth + "x" + image.naturalHeight;
    }, icon.src);
    expect(size).toBe(icon.sizes);
  }
});

test("offline launch has no cached content or queued requests", async ({page, context}) => {
  await page.route("**/api/me", r => r.fulfill(unauth));
  await mockPublicApis(page);
  await page.goto("/");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/Offline\. Keep drafts/)).toBeVisible();
  const response = await page.reload();
  expect(response?.status()).toBe(503);
  expect(response?.headers()["cache-control"]).toBe("no-store");
  await expect(page.getByRole("heading", {name:"Unable to connect"})).toBeVisible();
  expect(await page.evaluate(async () => {
    const urls = ["/api/tickets", "/api/auth/callback", "/authority/admin", "/citizen"];
    return Promise.all(urls.map(url => fetch(url).then(() => true, () => false)));
  })).toEqual([false, false, false, false]);
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await context.setOffline(false);
  await page.getByText("Retry public map").click();
  await expect(page.locator(".leaflet-container")).toBeVisible();
});

test("expanded map restores the panel on Escape and supports local coordinate selection",async({page})=>{
  await page.route("**/api/me", r=>r.fulfill(unauth));
  await mockPublicApis(page);
  await page.goto("/");
  await page.getByRole("button",{name:"Full screen map"}).click();
  await expect(page.getByRole("button",{name:"Exit full screen"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Full screen map"})).toBeVisible();
  await page.getByText("Map key",{exact:true}).click();
  await page.getByLabel("Find coordinates").fill("0,0");
  await page.getByRole("button",{name:"Go to pin"}).click();
  await expect(page.getByText(/within this city view/)).toBeVisible();
  await page.getByLabel("Find coordinates").fill("23.52,87.31");
  await page.getByRole("button",{name:"Go to pin"}).click();
  await expect(page.getByLabel("Find coordinates")).toBeHidden();
});

test("account checks reserve space without flashing a guest sign-in link",async({page})=>{
  await mockPublicApis(page);
  const release = Promise.withResolvers<void>();
  await page.route("**/api/me", async route => {
    await release.promise;
    await route.fulfill(unauth);
  });
  await page.goto("/");
  await expect(page.getByText("Checking account…").first()).toBeAttached();
  await expect(page.getByRole("link",{name:"Sign in"})).toHaveCount(0);
  release.resolve();
  await expect(page.getByRole("link",{name:"Sign in"})).toBeVisible();
});

test("public map remembers zoom in this tab and exposes tile retry", async ({page})=>{
  await mockPublicApis(page);
  await page.route("**/api/me",r=>r.fulfill(unauth));
  await page.goto("/");
  await expect(page.getByRole("list",{name:"Visible hazards"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Reload map tiles"})).toBeVisible();
  await page.locator(".leaflet-control-zoom-in").click();
  const key="civicshield.zoom.durgapur";
  await expect.poll(()=>page.evaluate(k=>sessionStorage.getItem(k),key)).toBe("14");
  const restored=page.waitForRequest(r=>r.url().includes("tile.openstreetmap.org/14/"));
  await page.reload();
  await restored;
  await page.getByRole("button",{name:"Full screen map"}).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Full screen map"})).toHaveAttribute("aria-pressed","false");
  await page.route("https://tile.openstreetmap.org/**", route => route.fulfill({
    contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'
  }));
  const retry = page.getByRole("button",{name:"Reload map tiles"});
  await retry.click();
  await expect(page.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await expect(retry).toBeHidden();
});
