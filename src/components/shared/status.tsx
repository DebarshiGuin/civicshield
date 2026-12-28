"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Copy, Loader2 } from "lucide-react";
import type { ErrorCode, TicketStatus } from "@/lib/contracts";
import {
  REPORT_STATUS_LABELS,
  STATUS_LABELS,
  formatTimestamp,
  formatUtc,
  shortId,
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
        : status === "in_progress" || status === "acknowledged" || status === "assigned"
            ? "info"
            : "warning";
  return <Badge key={status} className="motion-status" variant={variant}>{STATUS_LABELS[status]}</Badge>;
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
  return <Badge key={status} className="motion-status" variant={variant}>{REPORT_STATUS_LABELS[status]}</Badge>;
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

export function PriorityBadge({
  priority,
}: {
  priority: "low" | "medium" | "high";
}) {
  const variant =
    priority === "high"
      ? "danger"
      : priority === "medium"
        ? "warning"
        : "neutral";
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
        className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
        aria-label={copied ? `Copied ${label}` : `Copy full ${label} ${id}`}
        title={copied ? "Copied" : `Copy full ${label}`}
      >
        {copied ? (
          <Check className="h-3 w-3 text-success" aria-hidden="true" />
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

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 py-6 text-sm text-muted-foreground"
    >
      <div className="flex items-center gap-2">
      <Loader2
        className="h-4 w-4 animate-spin text-primary shrink-0"
        aria-hidden="true"
      />
      <span>{label}</span>
      </div>
      {/report|ticket|queue|assignment|department/i.test(label) && (
        <div aria-hidden="true" className="mt-4 grid gap-3">
          {[0,1].map(i => <div key={i} className="space-y-3 rounded-md border border-border p-4">
            <div className="h-4 w-2/5 rounded bg-muted" />
            <div className="h-3 w-3/4 rounded bg-muted" />
          </div>)}
        </div>
      )}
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
    <div className="motion-enter px-5 py-10 text-center">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground sm:text-sm">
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
  const title = context
    ? `${context} (${error.code})`
    : `Request failed (${error.code})`;
  return (
    <Alert variant="error" title={title}>
      <p>{error.message}</p>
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
