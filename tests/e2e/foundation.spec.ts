import { expect, test } from "@playwright/test";

test("public map homepage renders without authentication", async ({ page }) => {
  await page.route("https://*.tile.openstreetmap.org/**", (r) => r.abort());
  await page.goto("/");
  await expect(page.getByRole("link", { name: /CivicShield/ })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Civic hazard map" })
  ).toBeVisible();
});

test("health, login, and security headers respond", async ({ request }) => {
  const home = await request.get("/");
  expect(home.status()).toBe(200);
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'"
  );
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ data: { status: "ok", stage: "A" } });
  expect((await request.get("/login")).status()).toBe(200);
});

test("legacy authority routes redirect safely to /authority/*", async ({
  request,
}) => {
  for (const role of ["verifier", "staff", "supervisor", "admin"]) {
    const res = await request.get(`/${role}`, { maxRedirects: 0 });
    expect([307, 308]).toContain(res.status());
    expect(res.headers()["location"]).toContain(`/authority/${role}`);
  }
});
