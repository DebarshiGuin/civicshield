"use client";

import React, { useState } from "react";
import { Clock, ExternalLink, ImageOff } from "lucide-react";
import type { TicketDetail } from "@/lib/contracts";
import { EVENT_KIND_LABELS } from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import { ApiErrorBanner, TimestampText } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";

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
    <ol className="relative space-y-4 border-l border-border pl-5">
      {ordered.map((ev) => {
        const isEscalation = ev.kind === "deadline_missed";
        const isNegative =
          ev.kind === "proof_rejected" || ev.kind === "reopen_rejected";
        return (
          <li key={ev.id} className="relative">
            <span
              className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${
                isEscalation
                  ? "bg-danger"
                  : isNegative
                    ? "bg-warning"
                    : "bg-primary"
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-foreground">
                {EVENT_KIND_LABELS[ev.kind] ?? ev.kind}
              </span>
              {isEscalation && <Badge variant="danger">Escalation</Badge>}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {ev.description}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <TimestampText value={ev.created_at} />
            </p>
          </li>
        );
      })}
    </ol>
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
      setError(res.error);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        size="sm"
        onClick={loadMedia}
        disabled={loading}
      >
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        {loading ? "Requesting signed URL…" : label}
      </Button>
      {error && <ApiErrorBanner error={error} context="Media lookup" />}
      {url && (
        <div className="space-y-1.5 rounded-md border border-border bg-muted/30 p-2">
          {/* Short-lived signed URL from server */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={label}
            className="max-h-64 w-auto rounded object-contain"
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
