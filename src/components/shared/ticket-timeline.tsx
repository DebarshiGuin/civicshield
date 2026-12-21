"use client";

import React, { useState } from "react";
import { Clock, ExternalLink, EyeOff, ImageOff, MapPin, RefreshCw } from "lucide-react";
import type { TicketDetail } from "@/lib/contracts";
import { CATEGORY_LABELS, EVENT_KIND_LABELS, formatUtc } from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import { ApiErrorBanner, CopyId, TimestampText } from "@/components/shared/status";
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
        No audit timeline events recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-border/80 pl-5">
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
              ? "bg-emerald-600"
              : "bg-info";
        return (
          <li
            key={ev.id}
            className={`relative rounded-md border px-3 py-2.5 ${
              isEscalation
                ? "border-red-200 bg-red-50/40"
                : isNegative
                  ? "border-amber-200 bg-amber-50/40"
                  : isPositive
                    ? "border-emerald-200/80 bg-emerald-50/30"
                    : "border-border/70 bg-surface"
            }`}
          >
            <span
              className={`absolute -left-[27px] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${dotClass}`}
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {EVENT_KIND_LABELS[ev.kind] ?? ev.kind}
                </span>
                {isEscalation && <Badge variant="danger">Escalation</Badge>}
                {isNegative && <Badge variant="warning">Action returned</Badge>}
                {ev.kind === "proof_accepted" && (
                  <Badge variant="success">Closed</Badge>
                )}
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <TimestampText value={ev.created_at} />
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-foreground/85 break-words">
              {ev.description}
            </p>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground/90">
              {formatUtc(ev.created_at)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function ReportSummary({
  report,
  preview,
  photoLabel = "View original hazard photo",
}: {
  report: TicketDetail["report"];
  preview?: boolean;
  photoLabel?: string;
}) {
  return (
    <div className="space-y-2.5 rounded-md border border-border bg-muted/25 p-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">
            {CATEGORY_LABELS[report.category]}
          </span>
          <span className="text-xs text-muted-foreground capitalize">
            {report.city} · ward {report.ward}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          Report: <CopyId id={report.id} label="report ID" />
        </span>
      </div>
      <p className="leading-relaxed text-foreground/90 break-words">
        {report.description}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1 font-mono">
          <MapPin className="h-3 w-3 text-primary shrink-0" aria-hidden="true" />
          {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)} ({report.source}
          {report.accuracy_m !== null ? ` ±${report.accuracy_m}m` : ""})
        </span>
        <TimestampText value={report.created_at} />
      </div>
      <div className="pt-1">
        <MediaPreviewButton
          mediaId={report.photo_id}
          label={photoLabel}
          preview={preview}
        />
      </div>
    </div>
  );
}

export function MediaPreviewButton({
  mediaId,
  label,
  preview,
}: {
  mediaId: string | null;
  label: string;
  preview?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );

  if (!mediaId) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
        No photo attached (synthetic historical record)
      </span>
    );
  }

  async function loadMedia() {
    setError(null);
    setImgFailed(false);
    if (preview) {
      setError({
        code: "NOT_IMPLEMENTED",
        message:
          "Signed media URLs (GET /api/media/[id]) are unavailable in synthetic preview mode.",
      });
      return;
    }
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
          {url ? (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {loading ? "Requesting signed URL…" : url ? "Refresh link" : label}
        </Button>
        {url && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setUrl(null);
              setExpiresAt(null);
              setImgFailed(false);
            }}
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            Hide photo
          </Button>
        )}
      </div>
      {error && <ApiErrorBanner error={error} context="Media lookup" />}
      {imgFailed && (
        <Alert variant="warning" title="Photo link expired or failed to load">
          Click <strong>Refresh link</strong> above to request a new 60-second
          signed URL from the server.
        </Alert>
      )}
      {url && !imgFailed && (
        <div className="space-y-1.5 rounded-md border border-border bg-muted/30 p-2">
          {/* Short-lived signed URL from server */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={label}
            onError={() => setImgFailed(true)}
            className="max-h-72 w-auto rounded border border-border/50 bg-surface object-contain"
          />
          {expiresAt && (
            <p className="text-xs text-muted-foreground">
              Signed link expires: <TimestampText value={expiresAt} />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
