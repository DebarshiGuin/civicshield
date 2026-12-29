"use client";

import React, { useState } from "react";
import {
  Clock,
  ExternalLink,
  EyeOff,
  ImageOff,
  MapPin,
  RefreshCw,
} from "lucide-react";
import type { TicketDetail } from "@/lib/contracts";
import {
  CATEGORY_LABELS,
  EVENT_KIND_LABELS,
  cityLabel,
} from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import {
  ApiErrorBanner,
  CopyId,
  TimestampText,
} from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";

export function TicketTimeline({
  events,
}: {
  events: TicketDetail["events"];
}) {
  const ordered = [...events].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
  );

  if (ordered.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No audit events recorded yet.
      </p>
    );
  }

  return (
    <ol className="ml-1.5 border-l border-border-strong pl-5">
      {ordered.map((ev) => {
        const isEscalation = ev.kind === "deadline_missed";
        const isNegative =
          ev.kind === "proof_rejected" || ev.kind === "reopen_rejected";
        const isPositive =
          ev.kind === "proof_accepted" ||
          ev.kind === "report_approved" ||
          ev.kind === "reopen_approved";
        const dotClass = isEscalation
          ? "bg-danger"
          : isNegative
            ? "bg-warning"
            : isPositive
              ? "bg-success"
              : "bg-info";
        return (
          <li
            key={ev.id}
            className="motion-enter relative min-w-0 pb-6 last:pb-0"
          >
            <span
              className={`absolute -left-[26px] top-1 size-3 rounded-full border-2 border-surface ${dotClass}`}
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-semibold text-heading">
                  {EVENT_KIND_LABELS[ev.kind] ?? ev.kind.replaceAll("_"," ")}
                </span>
                {isEscalation && <Badge variant="danger">Escalated</Badge>}
                {isNegative && <Badge variant="warning">Returned</Badge>}
                {ev.kind === "proof_accepted" && (
                  <Badge variant="success">Closed</Badge>
                )}
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <TimestampText value={ev.created_at} />
              </span>
            </div>
            <p className="mt-1 break-words text-sm text-foreground/85">
              {ev.description}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function ReportSummary({
  report,
  photoLabel = "View original hazard photo",
}: {
  report: TicketDetail["report"];
  photoLabel?: string;
}) {
  return (
    <div className="min-w-0 space-y-2.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">
            {CATEGORY_LABELS[report.approved_category ?? report.category]}
            {report.approved_category && report.approved_category !== report.category &&
              <span className="ml-2 text-xs font-normal">Submitted as {CATEGORY_LABELS[report.category]}</span>}
          </span>
          <span className="text-xs text-muted-foreground">
            {cityLabel(report.city)} · ward {report.ward}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          Report: <CopyId id={report.id} label="report ID" />
        </span>
      </div>
      <p className="break-words text-foreground/90">{report.description}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1 font-mono">
          <MapPin className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
          {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)} (
          {report.source}
          {report.accuracy_m !== null ? ` ±${report.accuracy_m}m` : ""})
        </span>
        <TimestampText value={report.created_at} />
      </div>
      <MediaPreviewButton mediaId={report.photo_id} label={photoLabel} />
    </div>
  );
}

export function MediaPreviewButton({
  mediaId,
  label,
}: {
  mediaId: string | null;
  label: string;
}) {
  return <ScopedMedia key={mediaId} mediaId={mediaId} label={label}/>;
}

// Remount on a new attachment so the previous link cannot flash on a different ticket.
function ScopedMedia({mediaId,label}:{mediaId:string|null;label:string}) {
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );

  React.useEffect(()=>{
    if(!expiresAt) return;
    const timer=setTimeout(()=>{
      setExpired(true);
      setImgFailed(false);
      setUrl(null);
      setExpiresAt(null);
    },Math.max(0,Date.parse(expiresAt)-Date.now()));
    return ()=>clearTimeout(timer);
  },[expiresAt]);

  if (!mediaId) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
        No photo attached
      </span>
    );
  }

  async function loadMedia() {
    setExpired(false);
    setError(null);
    setImgFailed(false);
    setLoading(true);
    const res = await safeApi<{ url: string; expires_at: string }>(
      `media/${mediaId}`
    );
    setLoading(false);
    if ("data" in res) {
      setUrl(res.data.url);
      setExpiresAt(res.data.expires_at);
    } else {
      setUrl(null);
      setExpiresAt(null);
      setError(res.error);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={loadMedia}
          disabled={loading}
        >
          {url || expired ? (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {loading ? "Requesting link…" : url || expired ? "Refresh link" : label}
        </Button>
        {url && (
          <Button
            disabled={loading}
            variant="ghost"
            size="sm"
            onClick={() => {
              setUrl(null);
              setExpiresAt(null);
              setImgFailed(false);
            }}
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            Hide
          </Button>
        )}
      </div>
      {error && <ApiErrorBanner error={error} context="Media lookup" />}
      {imgFailed && (
        <Alert variant="warning" title="Photo could not load">
          Check your connection and select Refresh link to try again.
        </Alert>
      )}
      {expired && (
        <Alert variant="warning" title="Photo link expired">
          Click <strong>Refresh link</strong> to request a new 60-second signed
          URL.
        </Alert>
      )}
      {url && !imgFailed && (
        <div className="space-y-1.5 rounded-md border border-border bg-surface p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={url}
            referrerPolicy="no-referrer"
            src={url}
            alt={label}
            onError={() => setImgFailed(true)}
            className="mx-auto max-h-72 max-w-full rounded object-contain"
          />
          {expiresAt && (
            <p className="text-[11px] text-muted-foreground">
              Link expires: <TimestampText value={expiresAt} />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
