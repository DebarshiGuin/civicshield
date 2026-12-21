"use client";

import React, { useState } from "react";
import { Check, X } from "lucide-react";
import { ProofReview, ReopenReview, Review, type Report, type Ticket, type TicketDetail } from "@/lib/contracts";
import { CATEGORY_LABELS } from "@/lib/ui/format";
import { postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import {
  ApiErrorBanner,
  CopyId,
  ReportStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { MediaPreviewButton } from "@/components/shared/ticket-timeline";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

export function ReportReviewItem({
  report,
  preview,
  onReviewed,
}: {
  report: Report;
  preview: boolean;
  onReviewed: () => void;
}) {
  const { getRequestId, reset } = useRequestId();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submitDecision(decision: "approve" | "reject") {
    setError(null);
    setNotice(null);
    const signature = `report-review:${report.id}:${decision}:${reason.trim()}`;
    const parsed = Review.safeParse({
      request_id: getRequestId(signature),
      decision,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message: "A review reason (3–1000 characters) is required for both approve and reject.",
      });
      return;
    }
    if (preview) {
      setNotice(
        `Synthetic preview only: validated ${decision} for report ${report.id.slice(0, 8)} with reason "${parsed.data.reason}". Not persisted.`
      );
      return;
    }
    setSubmitting(true);
    const res = await postJson<{ report: Report; ticket: Ticket | null }>(
      `reports/${report.id}/review`,
      parsed.data
    );
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    setNotice(
      res.data.ticket
        ? `Report approved and ticket ${res.data.ticket.id.slice(0, 8)} created.`
        : `Report ${res.data.report.status}. No ticket created.`
    );
    onReviewed();
  }

  return (
    <article className="space-y-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ReportStatusBadge status={report.status} />
            <span className="text-sm font-semibold text-foreground">
              {CATEGORY_LABELS[report.category]}
            </span>
            <span className="text-xs text-muted-foreground capitalize">
              {report.city} · ward {report.ward}
            </span>
          </div>
          <p className="text-sm text-foreground/90">{report.description}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              Report: <CopyId id={report.id} label="report ID" />
            </span>
            <span>
              {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)} ({report.source}
              {report.accuracy_m !== null ? ` ±${report.accuracy_m}m` : ""})
            </span>
            <TimestampText value={report.created_at} />
          </div>
        </div>
      </div>

      <MediaPreviewButton
        mediaId={report.photo_id}
        label="View report photo"
        preview={preview}
      />

      {report.status === "pending" && (
        <div className="space-y-3 border-t border-border pt-3">
          {notice && (
            <Alert variant={preview ? "info" : "success"}>{notice}</Alert>
          )}
          {error && <ApiErrorBanner error={error} context="Report review failed" />}
          <div className="space-y-1">
            <Label htmlFor={`review-reason-${report.id}`}>
              Review reason (required)
            </Label>
            <Textarea
              id={`review-reason-${report.id}`}
              placeholder="Explain why this report is approved or rejected…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={submitting}
              onClick={() => submitDecision("approve")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve &amp; route
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitDecision("reject")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject report
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

export function ProofReviewForm({
  ticketId,
  canReview,
  proof,
  preview,
  onReviewed,
}: {
  ticketId: string;
  canReview: boolean;
  proof: TicketDetail["proofs"][number];
  preview: boolean;
  onReviewed: () => void;
}) {
  const { getRequestId, reset } = useRequestId();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submitDecision(decision: "approve" | "reject") {
    setError(null);
    setNotice(null);
    const sig = `proof-review:${ticketId}:${proof.id}:${decision}:${reason.trim()}`;
    const parsed = ProofReview.safeParse({
      request_id: getRequestId(sig),
      proof_id: proof.id,
      decision,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message: "Review reason (3–1000 characters) is required.",
      });
      return;
    }
    if (preview) {
      setNotice(
        `Synthetic preview only: validated proof ${decision} for proof_id ${proof.id.slice(0, 8)}. Not persisted.`
      );
      return;
    }
    setSubmitting(true);
    const res = await postJson<Ticket>(`tickets/${ticketId}/proof-review`, parsed.data);
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    setNotice(`Proof ${decision === "approve" ? "approved" : "rejected"}; ticket status is now ${res.data.status}.`);
    onReviewed();
  }

  return (
    <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          Explicit proof_id: <CopyId id={proof.id} label="proof ID" />
        </span>
        <ReportStatusBadge status={proof.status} />
      </div>
      <p className="text-sm text-foreground">{proof.description}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MediaPreviewButton
          mediaId={proof.media_id}
          label="View after-repair photo"
          preview={preview}
        />
        <TimestampText value={proof.created_at} className="text-xs text-muted-foreground" />
      </div>

      {canReview && proof.status === "pending" && (
        <div className="space-y-2 border-t border-border pt-3">
          {notice && (
            <Alert variant={preview ? "info" : "success"}>{notice}</Alert>
          )}
          {error && <ApiErrorBanner error={error} context="Proof review failed" />}
          <Label htmlFor={`proof-reason-${proof.id}`}>
            Independent proof review reason (required)
          </Label>
          <Textarea
            id={`proof-reason-${proof.id}`}
            placeholder="Record verification findings for this repair proof…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={submitting}
              onClick={() => submitDecision("approve")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Accept proof &amp; close
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitDecision("reject")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject proof (return to In Progress)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReopenReviewForm({
  ticketId,
  canReview,
  request,
  preview,
  onReviewed,
}: {
  ticketId: string;
  canReview: boolean;
  request: TicketDetail["reopen_requests"][number];
  preview: boolean;
  onReviewed: () => void;
}) {
  const { getRequestId, reset } = useRequestId();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submitDecision(decision: "approve" | "reject") {
    setError(null);
    setNotice(null);
    const sig = `reopen-review:${ticketId}:${request.id}:${decision}:${reason.trim()}`;
    const parsed = ReopenReview.safeParse({
      request_id: getRequestId(sig),
      reopen_id: request.id,
      decision,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message: "Review reason (3–1000 characters) is required.",
      });
      return;
    }
    if (preview) {
      setNotice(
        `Synthetic preview only: validated reopen ${decision} for reopen_id ${request.id.slice(0, 8)}. Not persisted.`
      );
      return;
    }
    setSubmitting(true);
    const res = await postJson<Ticket>(`tickets/${ticketId}/reopen-review`, parsed.data);
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    setNotice(`Reopen request ${decision === "approve" ? "approved" : "rejected"}; ticket status is now ${res.data.status}.`);
    onReviewed();
  }

  return (
    <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          Explicit reopen_id: <CopyId id={request.id} label="reopen ID" />
        </span>
        <ReportStatusBadge status={request.status} />
      </div>
      <p className="text-sm text-foreground">{request.reason}</p>
      <TimestampText value={request.created_at} className="text-xs text-muted-foreground" />

      {canReview && request.status === "pending" && (
        <div className="space-y-2 border-t border-border pt-3">
          {notice && (
            <Alert variant={preview ? "info" : "success"}>{notice}</Alert>
          )}
          {error && <ApiErrorBanner error={error} context="Reopen review failed" />}
          <Label htmlFor={`reopen-reason-${request.id}`}>
            Reopen decision reason (required)
          </Label>
          <Textarea
            id={`reopen-reason-${request.id}`}
            placeholder="Explain approval or rejection of this reopen request…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={submitting}
              onClick={() => submitDecision("approve")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve reopen
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitDecision("reject")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject reopen
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
