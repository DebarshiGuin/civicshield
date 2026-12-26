import { HazardIcon } from "@/components/shared/hazard-icon";
import { LoaderCircle, MapPin, X } from "lucide-react";
import type { PublicHazard } from "@/lib/contracts";
import {
  CATEGORY_LABELS,
  STATUS_MARKER_COLORS,
  cityLabel,
  shortId,
} from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";
import { TicketStatusBadge, TimestampText } from "@/components/shared/status";
import { Button } from "@/components/ui/button";

export function HazardDetail({
  hazard,
  onClose,
}: {
  hazard: PublicHazard;
  onClose: () => void;
}) {
  return (
    <section aria-label="Hazard detail" className="border-b border-border bg-selected-bg px-5 py-4">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold text-heading">{CATEGORY_LABELS[hazard.category]}</h2>
        <TicketStatusBadge status={hazard.status} />
        <Button variant="ghost" size="icon" className="ml-auto" aria-label="Close hazard detail" onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <p className="mb-2 flex items-center gap-1.5 text-sm tabular-nums">
        <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {hazard.latitude.toFixed(4)}, {hazard.longitude.toFixed(4)} (generalized)
      </p>
      <p className="text-xs leading-5 text-muted-foreground">
        {cityLabel(hazard.city)} · Ref <span className="font-mono">{shortId(hazard.id)}</span>
        <TimestampText value={hazard.created_at} className="block" />
      </p>
    </section>
  );
}

function EmptyMap() {
  return (
    <svg aria-hidden="true" viewBox="0 0 108 68" fill="none" className="mx-auto mb-4 h-16 text-border-strong" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path fill="var(--surface-muted)" d="m17 23 25-8 25 8 24-8 9 35-29 9-31-9-32 9z" />
      <path d="m42 15-2 35m27-27 4 36M13 38l28-7 28 9 26-9M26 20l-6 35m59-36 6 35" />
      <path stroke="var(--muted-foreground)" strokeDasharray="3 3" d="m21 47 19-5 15 4 32-12" />
      <g stroke="var(--primary)" strokeWidth="2">
        <path fill="var(--surface)" d="M55 43C50 37 41 28 41 19a14 14 0 0 1 28 0c0 9-9 18-14 24Z" />
        <circle cx="55" cy="19" r="5" />
      </g>
    </svg>
  );
}

export function HazardList({
  hazards,
  loading,
  selectedId,
  onSelect,
  filtered,
  pausedReason,
  onReset,
}: {
  hazards: PublicHazard[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (hazard: PublicHazard) => void;
  filtered: boolean;
  pausedReason: string | null;
  onReset: () => void;
}) {
  if (loading) return (
    <p role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {messages.map.loadingHazards}
    </p>
  );

  if (!hazards.length) return (
    <div role="status" className="my-auto px-5 py-8 text-center">
      <EmptyMap />
      <h2 className="text-base font-semibold tracking-tight text-heading">
        {pausedReason ? "No public hazards shown" : messages.map.noHazards}
      </h2>
      <p className="mx-auto mt-1.5 max-w-64 text-sm leading-5 text-muted-foreground">
        {pausedReason ?? (filtered ? "Change your filters or move the map to search another area." : messages.map.noHazardsHint)}
      </p>
      {!pausedReason && !filtered && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onReset}>
          <MapPin className="size-4" aria-hidden="true" />
          Return to city center
        </Button>
      )}
    </div>
  );

  return (
    <ul className="divide-y divide-border" aria-label="Visible hazards">
      {hazards.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-pressed={item.id === selectedId}
            onClick={() => onSelect(item)}
            className="flex w-full cursor-pointer items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-muted focus-visible:-outline-offset-2 aria-pressed:bg-selected-bg"
          >
            <span
              className="grid size-8 shrink-0 place-items-center rounded-full text-white"
              style={{ backgroundColor: STATUS_MARKER_COLORS[item.status].stroke }}
              aria-hidden="true"
            ><HazardIcon category={item.category} /></span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-heading">{CATEGORY_LABELS[item.category]}</span>
                <TicketStatusBadge status={item.status} />
              </span>
              <span className="mt-1 flex flex-wrap justify-between gap-x-2 text-xs leading-5 text-muted-foreground">
                <span>{cityLabel(item.city)}</span>
                <TimestampText value={item.created_at} />
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
