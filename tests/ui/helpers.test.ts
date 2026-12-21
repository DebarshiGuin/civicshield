import { describe, expect, it, vi } from "vitest";
import {
  formatBytes,
  formatTimestamp,
  formatUtc,
  isOverdue,
  isPreviewParam,
  shortId,
  validateImageFile,
  withPreview,
} from "@/lib/ui/format";
import { extractError, safeApi } from "@/lib/ui/api";
import {
  getPreviewDetail,
  uiCatalog,
  uiIdentities,
  uiReports,
  uiTicketDetails,
  uiTickets,
} from "@/fixtures/ui";
import { MAX_IMAGE_BYTES } from "@/lib/contracts";

describe("UI format & validation helpers", () => {
  it("shortens UUID references and formats UTC timestamps safely", () => {
    expect(shortId("50000000-0000-4000-8000-000000000001")).toBe("50000000");
    expect(formatTimestamp(null)).toBe("—");
    expect(formatUtc(null)).toBe("—");
    expect(formatUtc("2026-12-13T09:00:00Z")).toBe("2026-12-13 09:00:00 UTC");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KiB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MiB");
    const formatted = formatTimestamp("2026-12-13T09:00:00Z");
    expect(formatted).toContain("2026");
  });

  it("detects overdue deadlines accurately against completion or now", () => {
    expect(isOverdue("2026-12-10T00:00:00Z", "2026-12-12T00:00:00Z")).toBe(true);
    expect(isOverdue("2026-12-15T00:00:00Z", "2026-12-12T00:00:00Z")).toBe(false);
    expect(isOverdue(null, null)).toBe(false);
  });

  it("validates image MIME types and 3 MiB cap", () => {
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

  it("handles preview query param explicitly", () => {
    expect(isPreviewParam("1")).toBe(true);
    expect(isPreviewParam("true")).toBe(true);
    expect(isPreviewParam("0")).toBe(false);
    expect(isPreviewParam(null)).toBe(false);
    expect(withPreview("/citizen", true)).toBe("/citizen?preview=1");
    expect(withPreview("/citizen?tab=all", true)).toBe("/citizen?tab=all&preview=1");
    expect(withPreview("/citizen", false)).toBe("/citizen");
  });

  it("returns null on extractError for valid data payloads", () => {
    expect(extractError({ data: { ok: true } })).toBeNull();
    const authMeta = extractError({
      error: { code: "UNAUTHENTICATED", message: "Sign in required" },
    });
    expect(authMeta?.isAuthError).toBe(true);
    expect(authMeta?.isPending).toBe(false);
    const unavailMeta = extractError({
      error: { code: "UNAVAILABLE", message: "Demo disabled" },
    });
    expect(unavailMeta?.isUnavailable).toBe(true);
  });
});

describe("safeApi error envelope wrapper", () => {
  it("extracts pending 501 metadata cleanly", () => {
    const meta = extractError({
      error: { code: "NOT_IMPLEMENTED", message: "Workflow is reserved for Stage B" },
    });
    expect(meta?.isPending).toBe(true);
    expect(meta?.isAuthError).toBe(false);
  });

  it("catches network rejections and returns typed UNAVAILABLE envelope", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("offline"));
    const res = await safeApi("me");
    expect("error" in res).toBe(true);
    if ("error" in res) {
      expect(res.error.code).toBe("UNAVAILABLE");
      expect(res.error.message).toContain("offline");
    }
    spy.mockRestore();
  });

  it("catches malformed non-envelope JSON responses", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ hello: "world" }), { status: 200 }));
    const res = await safeApi("me");
    expect("error" in res).toBe(true);
    if ("error" in res) {
      expect(res.error.code).toBe("INTERNAL");
    }
    spy.mockRestore();
  });
});

describe("UI synthetic fixtures conform to shared contracts", () => {
  it("provides valid identities, catalog, reports, tickets, and details", () => {
    expect(Object.keys(uiIdentities)).toEqual([
      "citizen",
      "verifier",
      "staff",
      "supervisor",
      "admin",
    ]);
    expect(uiCatalog.departments.length).toBeGreaterThanOrEqual(3);
    expect(uiReports.length).toBeGreaterThanOrEqual(3);
    expect(uiTickets.some((t) => t.status === "unassigned")).toBe(true);
    expect(uiTickets.some((t) => t.escalated)).toBe(true);
    const firstId = uiTickets[0].id;
    expect(getPreviewDetail(firstId)?.ticket.id).toBe(firstId);
    expect(Object.keys(uiTicketDetails).length).toBeGreaterThanOrEqual(3);
  });
});

describe("UI trust boundaries", () => {
  it.each([
    ["me", { data: { ...uiIdentities.admin, role: "unknown" } }],
    ["tickets", { data: null }],
    ["reports", { error: null }],
    ["me", { data: uiIdentities.staff, error: { code: "FORBIDDEN", message: "Denied" } }],
  ] as const)("rejects malformed %s responses", async (path, body) => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
    try {
      expect(await safeApi(path)).toMatchObject({ error: { code: "INTERNAL" } });
    } finally {
      spy.mockRestore();
    }
  });

  it("only resolves actual preview ticket IDs and models one ticket per approved report", () => {
    expect(getPreviewDetail("constructor")).toBeNull();
    expect(getPreviewDetail("missing")).toBeNull();
    const details = uiTickets.map(ticket => getPreviewDetail(ticket.id));
    expect(details.every(d => d?.report.status === "approved")).toBe(true);
    expect(new Set(details.map(d => d?.report.id)).size).toBe(uiTickets.length);
  });
});
