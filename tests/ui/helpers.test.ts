import { describe, expect, it, vi } from "vitest";
import {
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
  PublicHazardsPage,
  ReportReviewV2,
  safeInternalPath,
  ServiceArea,
} from "@/lib/ui/public-contracts";
import { extractError, safeApi } from "@/lib/ui/api";
import { MAX_IMAGE_BYTES } from "@/lib/contracts";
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

describe("v0.2 public contract adapters and safe redirects", () => {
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
      ReportReviewV2.safeParse({
        request_id: id,
        decision: "reject",
        reason: "Not a hazard",
        publish_public: true,
      }).success
    ).toBe(false);
    expect(
      ReportReviewV2.safeParse({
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
