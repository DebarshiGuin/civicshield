import type { Role, TicketStatus } from "@/lib/contracts";
import { imageMimeTypes, MAX_IMAGE_BYTES } from "@/lib/contracts";

export const CITY_LABELS = {
  durgapur: "Durgapur",
  bardhaman: "Burdwan",
} as const;

export function cityLabel(slug: string): string {
  if (slug === "bardhaman") return CITY_LABELS.bardhaman;
  if (slug === "durgapur") return CITY_LABELS.durgapur;
  return slug;
}

export function formatAreaLabel(slug: string, apiLabel?: string | null): string {
  if (slug === "bardhaman") return CITY_LABELS.bardhaman;
  if (slug === "durgapur") return CITY_LABELS.durgapur;
  return apiLabel?.trim() || slug;
}

export const DEFAULT_CITY_CENTERS = {
  durgapur: { lat: 23.5204, lng: 87.3119, label: "Durgapur" },
  bardhaman: { lat: 23.2324, lng: 87.8615, label: "Burdwan" },
} as const;

export const ROLE_ROUTES: Record<Role, string> = {
  citizen: "/citizen",
  verifier: "/authority/verifier",
  staff: "/authority/staff",
  supervisor: "/authority/supervisor",
  admin: "/authority/admin",
};

export const ROLE_LABELS: Record<Role, string> = {
  citizen: "Citizen",
  verifier: "Verifier",
  staff: "Department Staff",
  supervisor: "Supervisor",
  admin: "Administrator",
};

export { CATEGORY_LABELS } from "@/lib/categories";

export const STATUS_LABELS: Record<TicketStatus, string> = {
  unassigned: "Unassigned",
  assigned: "Assigned",
  acknowledged: "Acknowledged",
  in_progress: "In progress",
  proof_pending: "Proof pending",
  closed: "Closed",
};

/**
 * High-contrast status marker colors for the Leaflet public map.
 * Always paired with accessible text labels in lists, tooltips, and details.
 */
export const STATUS_MARKER_COLORS: Record<
  TicketStatus,
  { stroke: string; fill: string }
> = {
  unassigned: { stroke: "#92400e", fill: "#f59e0b" },
  assigned: { stroke: "#1e40af", fill: "#3b82f6" },
  acknowledged: { stroke: "#075985", fill: "#38bdf8" },
  in_progress: { stroke: "#3730a3", fill: "#6366f1" },
  proof_pending: { stroke: "#6d28d9", fill: "#8b5cf6" },
  closed: { stroke: "#065f46", fill: "#10b981" },
};

export const REPORT_STATUS_LABELS = {
  pending: "Pending review",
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
  published: "Published after review",
  repair_published: "Public repair photo approved",
  category_corrected: "Category corrected",
  manual_routing: "Manual assignment needed",
  publication_withdrawn: "Removed from public map",
  report_approved: "Report approved",
  acknowledged: "Acknowledged by staff",
  started: "Work started",
  work_updated: "Work update",
  proof_submitted: "Repair proof submitted",
  proof_accepted: "Proof accepted — closed",
  proof_rejected: "Proof rejected",
  deadline_missed: "Deadline missed (escalated)",
  complaint_created: "Complaint logged",
  reopen_requested: "Reopen requested",
  reopen_approved: "Reopen approved",
  reopen_rejected: "Reopen rejected",
};

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function formatTimestamp(utcIso: string | null | undefined): string {
  if (!utcIso) return "—";
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return utcIso;
  return date.toLocaleString("en-GB", {
    year: "numeric",
    month: "2-digit",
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
  if (!file) return "Select an image file.";
  if (!imageMimeTypes.includes(file.type as (typeof imageMimeTypes)[number])) {
    return "Only JPEG, PNG, or WebP images are supported.";
  }
  if (file.size === 0) {
    return "Selected file is empty.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    return `File is ${mb} MiB; maximum allowed size is 2.00 MiB.`;
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1
    ? [Array.from(words[0])[0], Array.from(words[words.length - 1])[0]]
    : Array.from(words[0]).slice(0, 2);
  return Array.from(letters.join("").toUpperCase()).slice(0, 2).join("");
}
