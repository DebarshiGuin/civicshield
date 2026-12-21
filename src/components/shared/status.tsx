"use client";

import React, { useState } from "react";
import { Check, Copy, AlertTriangle, Loader2 } from "lucide-react";
import type { ErrorCode, TicketStatus } from "@/lib/contracts";
import {
  REPORT_STATUS_LABELS,
  STATUS_LABELS,
  shortId,
  formatTimestamp,
  formatUtc,
} from "@/lib/ui/format";
import { Badge } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const variant =
    status === "closed"
      ? "success"
      : status === "proof_pending"
        ? "purple"
        : status === "in_progress"
          ? "info"
          : status === "acknowledged"
            ? "info"
            : status === "assigned"
              ? "neutral"
              : "warning";
  return <Badge variant={variant}>{STATUS_LABELS[status]}</Badge>;
}

export function ReportStatusBadge({
  status,
}: {
  status: "pending" | "approved" | "rejected";
}) {
  const variant =
    status === "approved"
      ? "success"
      : status === "rejected"
        ? "danger"
        : "warning";
  return <Badge variant={variant}>{REPORT_STATUS_LABELS[status]}</Badge>;
}

export function EscalationBadge({ escalated }: { escalated: boolean }) {
  if (!escalated) return null;
  return (
    <Badge variant="danger" aria-label="Escalated: missed deadline">
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      Escalated
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: "low" | "medium" | "high" }) {
  const variant =
    priority === "high" ? "danger" : priority === "medium" ? "warning" : "neutral";
  return <Badge variant={variant}>{priority.toUpperCase()}</Badge>;
}

export function CopyId({ id, label = "ID" }: { id: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
      <span title={id}>{shortId(id)}</span>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
        aria-label={copied ? `Copied ${label}` : `Copy full ${label} ${id}`}
        title={copied ? "Copied" : `Copy full ${label}`}
      >
        {copied ? (
          <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
        ) : (
          <Copy className="h-3 w-3" aria-hidden="true" />
        )}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `Copied full ${label}` : ""}
      </span>
    </span>
  );
}

export function StatGrid({
  items,
}: {
  items: { label: string; value: number | string; tone?: "default" | "danger" | "warning" | "success" }[];
}) {
  return (
    <dl
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      aria-label="Summary counts"
    >
      {items.map((item) => {
        const valueClass =
          item.tone === "danger"
            ? "text-danger"
            : item.tone === "warning"
              ? "text-warning"
              : item.tone === "success"
                ? "text-emerald-700"
                : "text-foreground";
        return (
          <div
            key={item.label}
            className="rounded-lg border border-border bg-surface px-3.5 py-3 shadow-xs"
          >
            <dt className="text-xs font-medium text-muted-foreground truncate">
              {item.label}
            </dt>
            <dd className={`mt-1 text-xl font-semibold tabular-nums ${valueClass}`}>
              {item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function TimestampText({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  if (!value) return <span className={className}>—</span>;
  return (
    <time
      dateTime={value}
      title={formatUtc(value)}
      className={className}
      suppressHydrationWarning
    >
      {formatTimestamp(value)}
    </time>
  );
}

export function LoadingState({ label = "Loading data…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-md border border-border bg-surface px-4 py-6 text-sm text-muted-foreground"
    >
      <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-8 text-center">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ApiErrorBanner({
  error,
  onRetry,
  context,
}: {
  error: { code: ErrorCode | string; message: string };
  onRetry?: () => void;
  context?: string;
}) {
  const isPending = error.code === "NOT_IMPLEMENTED";
  const title = isPending
    ? `Pending backend endpoint (HTTP 501 · ${error.code})`
    : context
      ? `${context} (${error.code})`
      : `Request error (${error.code})`;

  return (
    <Alert variant={isPending ? "warning" : "error"} title={title}>
      <p>{error.message}</p>
      {isPending && (
        <p className="mt-1 text-xs opacity-90">
          This action is not implemented on this server. No changes were saved.
        </p>
      )}
      {onRetry && (
        <div className="mt-2">
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </Alert>
  );
}
