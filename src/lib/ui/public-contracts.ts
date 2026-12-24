import { z } from "zod";
import { Category, City, Id, Review, TicketStatus, Timestamp } from "@/lib/contracts";

/**
 * Narrow local typed adapter for the fixed CivicShield v0.2 contracts
 * implemented concurrently by BACKEND. Keep canonical contracts untouched here.
 */
export const ServiceArea = z.object({
  slug: City,
  label: z.string().min(1),
  center: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]), // [west, south, east, north]
  reporting_enabled: z.boolean(),
});
export type ServiceArea = z.infer<typeof ServiceArea>;

export const PublicHazard = z.object({
  id: Id,
  city: City,
  category: Category,
  status: TicketStatus,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  created_at: Timestamp,
});
export type PublicHazard = z.infer<typeof PublicHazard>;

export const PublicHazardsPage = z.object({
  items: z.array(PublicHazard),
  next_cursor: z.string().nullable(),
});
export type PublicHazardsPage = z.infer<typeof PublicHazardsPage>;

/**
 * Extended v0.2 report-review request payload adding publish_public.
 * Rejected reports must never set publish_public=true.
 */
export const ReportReviewV2 = Review.extend({
  publish_public: z.boolean(),
}).refine((v) => (v.decision === "reject" ? v.publish_public === false : true), {
  message: "Rejected reports cannot be published to the public map.",
});
export type ReportReviewV2 = z.infer<typeof ReportReviewV2>;

export function isPointInBounds(
  lat: number,
  lng: number,
  bounds: [number, number, number, number]
): boolean {
  const [west, south, east, north] = bounds;
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

export function findServiceAreaForPoint(
  areas: ServiceArea[],
  lat: number,
  lng: number
): ServiceArea | null {
  return areas.find((a) => isPointInBounds(lat, lng, a.bounds)) ?? null;
}

/**
 * Accepts only safe internal relative paths starting with a single "/".
 * Rejects protocol-relative URLs, external URLs, and malformed values.
 */
export function safeInternalPath(
  raw: string | null | undefined,
  fallback = "/citizen"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (/^\/[a-zA-Z]+:/.test(trimmed)) return fallback;
  return trimmed;
}
