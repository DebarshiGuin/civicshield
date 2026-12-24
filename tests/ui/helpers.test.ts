import { describe, expect, it, vi } from "vitest";
import {
  cityLabel,
  formatAreaLabel,
  formatBytes,
  formatTimestamp,
  formatUtc,
  isOverdue,
  shortId,
  validateImageFile,
} from "@/lib/ui/format";
import {
  findServiceAreaForPoint,
  isPointInBounds,
  visibleBounds,
} from "@/lib/ui/map";
import { getReportingAvailability } from "@/lib/ui/reporting";
import {
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  readPreferredCity,
  readStoredTheme,
  resolveTheme,
  writePreferredCity,
  writeStoredTheme,
} from "@/lib/ui/theme";
import { PublicHazardsPage, Review, ServiceArea } from "@/lib/contracts";
import { safeInternalPath } from "@/lib/contracts/destination";
import { extractError, safeApi } from "@/lib/ui/api";
import { RoutingUpsert, MAX_IMAGE_BYTES } from "@/lib/contracts";
import { uiIdentities } from "../fixtures/ui";

describe("UI format & validation helpers", () => {
  it("shortens UUID references and formats UTC timestamps safely", () => {
    expect(shortId("50000000-0000-4000-8000-000000000001")).toBe("50000000");
    expect(formatTimestamp(null)).toBe("—");
    expect(formatUtc(null)).toBe("—");
    expect(formatUtc("2026-12-13T09:00:00Z")).toBe("2026-12-13 09:00:00 UTC");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KiB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MiB");
    expect(formatTimestamp("2026-12-13T09:00:00Z")).toContain("2026");
  });

  it("displays Burdwan for bardhaman while keeping API slugs distinct", () => {
    expect(cityLabel("bardhaman")).toBe("Burdwan");
    expect(cityLabel("durgapur")).toBe("Durgapur");
    expect(formatAreaLabel("bardhaman", "Bardhaman (Burdwan)")).toBe("Burdwan");
    expect(formatAreaLabel("bardhaman", "Bardhaman")).toBe("Burdwan");
    expect(formatAreaLabel("durgapur", "Durgapur")).toBe("Durgapur");
    expect(formatAreaLabel("other-city", "Custom City")).toBe("Custom City");
  });

  it("detects overdue deadlines accurately", () => {
    expect(isOverdue("2026-12-10T00:00:00Z", "2026-12-12T00:00:00Z")).toBe(true);
    expect(isOverdue("2026-12-15T00:00:00Z", "2026-12-12T00:00:00Z")).toBe(false);
    expect(isOverdue(null, null)).toBe(false);
  });

  it("validates image MIME types and 3 MiB limit", () => {
    const valid = new File([new Uint8Array(100)], "ok.png", { type: "image/png" });
    expect(validateImageFile(valid)).toBeNull();

    const badType = new File([new Uint8Array(100)], "bad.gif", { type: "image/gif" });
    expect(validateImageFile(badType)).toContain("JPEG, PNG, or WebP");

    const empty = new File([], "empty.jpg", { type: "image/jpeg" });
    expect(validateImageFile(empty)).toContain("empty");

    const tooLarge = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "big.webp", {
      type: "image/webp",
    });
    expect(validateImageFile(tooLarge)).toContain("3.00 MiB");
  });
});

describe("Theme and storage helpers", () => {
  it("resolves theme modes correctly", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("handles available and unavailable storage gracefully", () => {
    const map = new Map<string, string>();
    const okStore = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
    expect(readStoredTheme(okStore)).toBe("system");
    expect(writeStoredTheme("dark", okStore)).toBe(true);
    expect(map.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(readStoredTheme(okStore)).toBe("dark");
    expect(writeStoredTheme("system", okStore)).toBe(true);
    expect(map.has(THEME_STORAGE_KEY)).toBe(false);

    writePreferredCity("bardhaman", okStore);
    expect(readPreferredCity(okStore)).toBe("bardhaman");

    const brokenStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredTheme(brokenStore)).toBe("system");
    expect(writeStoredTheme("dark", brokenStore)).toBe(false);
    expect(readPreferredCity(brokenStore)).toBeNull();
    expect(() => writePreferredCity("bardhaman", brokenStore)).not.toThrow();
  });

  it("ships a syntactically valid pre-paint theme init script", () => {
    expect(() => new Function(THEME_INIT_SCRIPT)).not.toThrow();
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("prefers-color-scheme: dark");
  });
});

describe("Reporting availability helper", () => {
  const disabledBurdwan = ServiceArea.parse({
    slug: "bardhaman",
    label: "Bardhaman",
    center: { latitude: 23.2324, longitude: 87.8615 },
    bounds: [87.78, 23.16, 87.95, 23.3],
    reporting_enabled: false,
  });

  it("distinguishes loading, areas error, disabled, unconfigured, and enabled", () => {
    expect(
      getReportingAvailability({
        city: "durgapur",
        activeArea: null,
        areasLoading: true,
        areasError: null,
      }).status
    ).toBe("loading");

    const err = getReportingAvailability({
      city: "bardhaman",
      activeArea: disabledBurdwan,
      areasLoading: false,
      areasError: { code: "UNAVAILABLE", message: "Offline" },
    });
    expect(err.status).toBe("areas_error");
    expect(err.canReport).toBe(false);

    const disabled = getReportingAvailability({
      city: "bardhaman",
      activeArea: disabledBurdwan,
      areasLoading: false,
      areasError: null,
    });
    expect(disabled.status).toBe("disabled");
    expect(disabled.canReport).toBe(false);
    expect(disabled.reason).toContain("Burdwan");

    const unconfigured = getReportingAvailability({
      city: "bardhaman",
      activeArea: null,
      areasLoading: false,
      areasError: null,
    });
    expect(unconfigured.status).toBe("unavailable");
    expect(unconfigured.reason).toContain("Burdwan");

    const enabled = getReportingAvailability({
      city: "bardhaman",
      activeArea: { ...disabledBurdwan, reporting_enabled: true },
      areasLoading: false,
      areasError: null,
    });
    expect(enabled.status).toBe("enabled");
    expect(enabled.canReport).toBe(true);
    expect(enabled.reason).toBeNull();
  });
});

describe("v0.2 public contracts and safe redirects", () => {
  const durgapur = ServiceArea.parse({
    slug: "durgapur",
    label: "Durgapur",
    center: { latitude: 23.5204, longitude: 87.3119 },
    bounds: [87.2, 23.45, 87.45, 23.62],
    reporting_enabled: true,
  });

  it("checks point-in-bounds and service area lookup", () => {
    expect(isPointInBounds(23.52, 87.31, durgapur.bounds)).toBe(true);
    expect(isPointInBounds(22.57, 88.36, durgapur.bounds)).toBe(false);
    expect(findServiceAreaForPoint([durgapur], 23.52, 87.31)?.slug).toBe("durgapur");
    expect(findServiceAreaForPoint([durgapur], 22.57, 88.36)).toBeNull();
  });

  it("rejects unsafe redirect paths", () => {
    expect(safeInternalPath("/citizen/report")).toBe("/citizen/report");
    expect(safeInternalPath("/authority/verifier")).toBe("/authority/verifier");
    expect(safeInternalPath("//evil.example")).toBe("/citizen");
    expect(safeInternalPath("https://evil.example")).toBe("/citizen");
    expect(safeInternalPath("/\\evil")).toBe("/citizen");
    expect(safeInternalPath(null, "/")).toBe("/");
  });

  it("prevents publishing rejected reports", () => {
    const id = "550e8400-e29b-41d4-a716-446655440000";
    expect(
      Review.safeParse({
        request_id: id,
        decision: "reject",
        reason: "Not a hazard",
        publish_public: true,
      }).success
    ).toBe(false);
    expect(
      Review.safeParse({
        request_id: id,
        decision: "approve",
        reason: "Verified pothole",
        publish_public: true,
      }).success
    ).toBe(true);
  });

  it("validates public hazards page strictly", () => {
    const ok = PublicHazardsPage.safeParse({
      items: [
        {
          id: "40000000-0000-4000-8000-000000000001",
          city: "durgapur",
          category: "pothole",
          status: "assigned",
          latitude: 23.52,
          longitude: 87.31,
          created_at: "2026-12-20T09:00:00Z",
        },
      ],
      next_cursor: null,
    });
    expect(ok.success).toBe(true);
  });
});

describe("safeApi error envelope wrapper", () => {
  it("extracts error metadata cleanly", () => {
    expect(extractError({ data: { ok: true } })).toBeNull();
    expect(
      extractError({ error: { code: "UNAUTHENTICATED", message: "Sign in" } })
        ?.isAuthError
    ).toBe(true);
    expect(
      extractError({ error: { code: "UNAVAILABLE", message: "Offline" } })
        ?.isUnavailable
    ).toBe(true);
  });

  it("catches network rejections and malformed payloads", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("offline"));
    const netErr = await safeApi("me");
    expect("error" in netErr && netErr.error.code).toBe("UNAVAILABLE");
    spy.mockRestore();

    const spy2 = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({ data: { ...uiIdentities.admin, role: "unknown" } })
      );
    const parseErr = await safeApi("me");
    expect("error" in parseErr && parseErr.error.code).toBe("INTERNAL");
    spy2.mockRestore();
  });

  it("rejects unknown API paths cleanly", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ data: {} }));
    const res = await safeApi("unknown-endpoint");
    expect("error" in res && res.error.code).toBe("INTERNAL");
    spy.mockRestore();
  });
});

it("limits zoomed-out views to the selected city and keeps generalized edge markers", () => {
  const bounds: [number, number, number, number] = [87.2, 23.4, 87.4, 23.6];
  const area = visibleBounds([80, 20, 90, 30], bounds)!;
  expect(area[0]).toBeLessThan(bounds[0]);
  expect(area[2] - area[0]).toBeLessThan(1);
  expect(visibleBounds([0, 0, 5, 5], bounds)).toBeNull();
});

it("reserves unmapped for manual assignment", () => {
  expect(
    RoutingUpsert.safeParse({
      city: "durgapur",
      category: "drain",
      ward: " unmapped ",
      department_id: crypto.randomUUID(),
    }).success
  ).toBe(false);
});

it("does not accept a success body on a failing HTTP status", async () => {
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: uiIdentities.admin }, { status: 503 }));
  try {
    expect(await safeApi("me")).toHaveProperty("error");
  } finally {
    request.mockRestore();
  }
});

it.each([401, 403])("handles HTTP %i even for non-JSON responses", async (status) => {
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("", { status }));
  try {
    expect(await safeApi("me")).toHaveProperty(
      "error.code",
      status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN"
    );
  } finally {
    request.mockRestore();
  }
});
