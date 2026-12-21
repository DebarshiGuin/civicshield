import type { Role, TicketStatus } from "@/lib/contracts";
import { imageMimeTypes, MAX_IMAGE_BYTES } from "@/lib/contracts";

export const CITY_CENTERS = {
  durgapur: { lat: 23.52, lng: 87.31, label: "Durgapur" },
  bardhaman: { lat: 23.23, lng: 87.86, label: "Bardhaman" },
} as const;

export const ROLE_ROUTES: Record<Role, string> = {
  citizen: "/citizen",
  verifier: "/verifier",
  staff: "/staff",
  supervisor: "/supervisor",
  admin: "/admin",
};

export const ROLE_LABELS: Record<Role, string> = {
  citizen: "Citizen",
  verifier: "Verifier",
  staff: "Department Staff",
  supervisor: "Supervisor",
  admin: "Administrator",
};

export const CATEGORY_LABELS = {
  pothole: "Pothole",
  manhole: "Open / Damaged Manhole",
  drain: "Blocked / Damaged Drain",
  wiring: "Exposed Wiring",
  other: "Other Hazard",
} as const;

export const STATUS_LABELS: Record<TicketStatus, string> = {
  unassigned: "Unassigned",
  assigned: "Assigned",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  proof_pending: "Proof Pending",
  closed: "Closed",
};

export const REPORT_STATUS_LABELS = {
  pending: "Pending Review",
  approved: "Approved",
  rejected: "Rejected",
} as const;

export const PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
} as const;

export const EVENT_KIND_LABELS: Record<string, string> = {
  assigned: "Assigned to department",
  report_approved: "Report approved",
  acknowledged: "Acknowledged by staff",
  started: "Work started",
  work_updated: "Work progress updated",
  proof_submitted: "Repair proof submitted",
  proof_accepted: "Repair proof accepted — closed",
  proof_rejected: "Repair proof rejected",
  deadline_missed: "Deadline missed (escalation)",
  complaint_created: "Citizen complaint logged",
  reopen_requested: "Reopen requested",
  reopen_approved: "Reopen approved",
  reopen_rejected: "Reopen rejected",
};

export function shortId(id: string): string {
  return id.slice(0, 8);
}

/**
 * Formats a UTC ISO timestamp into local display time with explicit timezone label
 * and ISO UTC reference tooltip.
 */
export function formatTimestamp(utcIso: string | null | undefined): string {
  if (!utcIso) return "—";
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return utcIso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function formatUtc(utcIso: string | null | undefined): string {
  if (!utcIso) return "—";
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return utcIso;
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function isOverdue(
  dueAt: string | null | undefined,
  completedAt: string | null | undefined
): boolean {
  if (!dueAt) return false;
  const dueMs = Date.parse(dueAt);
  if (Number.isNaN(dueMs)) return false;
  const compareMs = completedAt ? Date.parse(completedAt) : Date.now();
  return compareMs > dueMs;
}

export function validateImageFile(file: File | null): string | null {
  if (!file) return "Please select an image file.";
  if (
    !imageMimeTypes.includes(file.type as (typeof imageMimeTypes)[number])
  ) {
    return "Only JPEG, PNG, or WebP images are supported.";
  }
  if (file.size === 0) {
    return "Selected file is empty.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    return `File is ${mb} MiB; maximum allowed size is 3.00 MiB.`;
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function isPreviewParam(
  value: string | null | undefined
): boolean {
  return value === "1" || value === "true";
}

export function withPreview(path: string, preview: boolean): string {
  if (!preview) return path;
  return path.includes("?") ? `${path}&preview=1` : `${path}?preview=1`;
}
