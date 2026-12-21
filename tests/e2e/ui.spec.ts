import { test, expect } from "@playwright/test";

const CITIZEN_ID = "20000000-0000-4000-8000-000000000001";
const VERIFIER_ID = "20000000-0000-4000-8000-000000000003";
const DEPT_ROADS = "10000000-0000-4000-8000-000000000001";
const REPORT_ID = "30000000-0000-4000-8000-000000000011";
const TICKET_ID = "50000000-0000-4000-8000-000000000001";

/**
 * UI tests below mock /api/** responses to exercise frontend states (success,
 * HTTP 501 pending backend, validation errors, and 375px responsiveness).
 * Real backend auth/read checks live separately in foundation.spec.ts.
 */
test.describe("UI preview and mocked API flows", () => {
  test("login form validates input and surfaces 503 when demo is disabled", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/Too small|at least 1/i).first()).toBeVisible();

    await page.getByLabel("Handle").fill("citizen");
    await page.getByLabel("Access secret").fill("wrong-secret");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Sign-in failed (UNAVAILABLE)", { exact: true })).toBeVisible();
  });

  test("explicit preview mode shows banner across role screens", async ({ page }) => {
    for (const path of [
      "/citizen?preview=1",
      "/citizen/report?preview=1",
      "/verifier?preview=1",
      "/staff?preview=1",
      "/supervisor?preview=1",
      "/admin?preview=1",
    ]) {
      await page.goto(path);
      await expect(
        page.getByText("Synthetic UI preview — no persistence")
      ).toBeVisible();
    }
  });

  test("mocked citizen dashboard renders scoped data and surfaces 501 on ticket detail", async ({ page }) => {
    await page.route("**/api/me", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { id: CITIZEN_ID, handle: "citizen", name: "Demo Citizen", role: "citizen", department_id: null },
        }),
      })
    );
    await page.route("**/api/reports", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: REPORT_ID,
              citizen_id: CITIZEN_ID,
              city: "durgapur",
              ward: "demo-1",
              category: "pothole",
              description: "Mocked pothole report for UI check.",
              latitude: 23.52,
              longitude: 87.31,
              source: "manual",
              accuracy_m: null,
              photo_id: null,
              status: "pending",
              review_reason: null,
              created_at: "2026-12-20T09:00:00Z",
            },
          ],
        }),
      })
    );
    await page.route("**/api/tickets", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: TICKET_ID,
              hazard_id: "40000000-0000-4000-8000-000000000001",
              department_id: DEPT_ROADS,
              priority: "medium",
              status: "assigned",
              assigned_at: "2026-12-13T09:00:00Z",
              ack_due_at: "2026-12-14T09:00:00Z",
              resolve_due_at: "2026-12-20T09:00:00Z",
              acknowledged_at: null,
              closed_at: null,
              escalated: true,
              created_at: "2026-12-13T09:00:00Z",
            },
          ],
        }),
      })
    );
    await page.route("**/api/catalog", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            departments: [{ id: DEPT_ROADS, name: "Demo Roads", active: true }],
            rules: [],
            deadlines: [{ priority: "medium", ack_hours: 24, resolve_hours: 168 }],
          },
        }),
      })
    );
    await page.route(`**/api/tickets/${TICKET_ID}`, (route) =>
      route.fulfill({
        status: 501,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "NOT_IMPLEMENTED", message: "Detail reserved for Stage B" },
        }),
      })
    );

    await page.goto("/citizen");
    await expect(page.getByText("Mocked pothole report for UI check.")).toBeVisible();
    await expect(page.getByText("Escalated")).toBeVisible();

    await page.getByRole("link", { name: "View timeline" }).click();
    await expect(page.getByText(/HTTP 501.*NOT_IMPLEMENTED/)).toBeVisible();
    await expect(page.getByText("Detail reserved for Stage B")).toBeVisible();
  });

  test("mocked verifier review shows mocked 501 error and never fakes success", async ({ page }) => {
    await page.route("**/api/me", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { id: VERIFIER_ID, handle: "verifier", name: "Demo Verifier", role: "verifier", department_id: null },
        }),
      })
    );
    await page.route("**/api/reports", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: REPORT_ID,
              citizen_id: CITIZEN_ID,
              city: "durgapur",
              ward: "demo-1",
              category: "drain",
              description: "Mocked pending drain report.",
              latitude: 23.52,
              longitude: 87.31,
              source: "manual",
              accuracy_m: null,
              photo_id: null,
              status: "pending",
              review_reason: null,
              created_at: "2026-12-20T09:00:00Z",
            },
          ],
        }),
      })
    );
    await page.route("**/api/tickets", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: [] }),
      })
    );
    await page.route(`**/api/reports/${REPORT_ID}/review`, (route) =>
      route.fulfill({
        status: 501,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "NOT_IMPLEMENTED", message: "Workflow is reserved for Stage B" },
        }),
      })
    );

    await page.goto("/verifier");
    await page.getByLabel("Review reason (required)").fill("Verified synthetic location");
    await page.getByRole("button", { name: /Approve/ }).click();
    await expect(page.getByText(/HTTP 501.*NOT_IMPLEMENTED/)).toBeVisible();
    await expect(page.getByText("Workflow is reserved for Stage B")).toBeVisible();
  });

  test("mobile 375px layout renders without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/citizen?preview=1");
    await expect(page.getByRole("heading", { name: "Citizen dashboard" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);
  });
});
