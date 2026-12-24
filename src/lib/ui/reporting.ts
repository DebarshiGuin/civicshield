import type { ServiceArea } from "@/lib/contracts";
import { cityLabel } from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";

export type ReportingStatusKind =
  | "loading"
  | "areas_error"
  | "enabled"
  | "disabled"
  | "unavailable";

export interface ReportingAvailability {
  status: ReportingStatusKind;
  canReport: boolean;
  label: string;
  reason: string | null;
}

/**
 * Single source of truth for reporting CTA state and explanation across
 * Navigation, the public map sidebar/mobile bar, and /citizen/report.
 */
export function getReportingAvailability({
  city,
  activeArea,
  areasLoading,
  areasError,
}: {
  city: "durgapur" | "bardhaman";
  activeArea: ServiceArea | null;
  areasLoading: boolean;
  areasError: { code: string; message: string } | null;
}): ReportingAvailability {
  const name = cityLabel(city);

  if (areasError) {
    return {
      status: "areas_error",
      canReport: false,
      label: messages.app.reportUnavailable,
      reason: messages.map.reportingAreasError,
    };
  }

  if (areasLoading) {
    return {
      status: "loading",
      canReport: false,
      label: messages.app.checkingCoverage,
      reason: null,
    };
  }

  if (!activeArea) {
    return {
      status: "unavailable",
      canReport: false,
      label: messages.app.reportUnavailable,
      reason: messages.map.reportingUnconfigured(name),
    };
  }

  if (!activeArea.reporting_enabled) {
    return {
      status: "disabled",
      canReport: false,
      label: messages.app.reportingPaused,
      reason: messages.map.reportingDisabled(name),
    };
  }

  return {
    status: "enabled",
    canReport: true,
    label: messages.app.reportHazard,
    reason: null,
  };
}
