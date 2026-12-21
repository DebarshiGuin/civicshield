"use client";

import React, { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, MessageSquareWarning, RotateCcw } from "lucide-react";
import { CitizenAction } from "@/lib/contracts";
import {
  CATEGORY_LABELS,
  isOverdue,
  withPreview,
} from "@/lib/ui/format";
import { postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import { Workspace } from "@/components/shared/shell";
import { type WorkspaceProps, useTicketDetail } from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  CopyId,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  ReportStatusBadge,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import {
  MediaPreviewButton,
  TicketTimeline,
} from "@/components/shared/ticket-timeline";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

function CitizenTicketDetailContent(props: WorkspaceProps) {
  const { preview } = props;

  const { getRequestId: getComplaintReqId, reset: resetComplaintReqId } = useRequestId();
  const { getRequestId: getReopenReqId, reset: resetReopenReqId } = useRequestId();

  const { id: ticketId } = useParams<{ id: string }>();
  const { detail, loading, error, reload: loadDetail } = useTicketDetail(ticketId, props);

  const [complaintReason, setComplaintReason] = useState("");
  const [complaintMsg, setComplaintMsg] = useState<string | null>(null);
  const [complaintError, setComplaintError] = useState<{ code: string; message: string } | null>(null);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  const [reopenReason, setReopenReason] = useState("");
  const [reopenMsg, setReopenMsg] = useState<string | null>(null);
  const [reopenError, setReopenError] = useState<{ code: string; message: string } | null>(null);
  const [submittingReopen, setSubmittingReopen] = useState(false);

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setComplaintError(null);
    setComplaintMsg(null);
    const payload = {
      request_id: getComplaintReqId(`complaint:${ticketId}:${complaintReason.trim()}`),
      reason: complaintReason.trim(),
    };
    const parsed = CitizenAction.safeParse(payload);
    if (!parsed.success) {
      setComplaintError({
        code: "BAD_REQUEST",
        message: "Reason must be between 3 and 1000 characters.",
      });
      return;
    }
    if (preview) {
      setComplaintMsg("Synthetic preview only: complaint validated in memory (not persisted).");
      return;
    }
    setSubmittingComplaint(true);
    const res = await postJson<{ id: string }>(`tickets/${ticketId}/complaints`, parsed.data);
    setSubmittingComplaint(false);
    if ("error" in res) {
      setComplaintError(res.error);
    } else {
      setComplaintMsg(`Complaint recorded (ref ${res.data.id.slice(0, 8)}).`);
      setComplaintReason("");
      resetComplaintReqId();
      void loadDetail();
    }
  }

  async function submitReopen(e: React.FormEvent) {
    e.preventDefault();
    setReopenError(null);
    setReopenMsg(null);
    const payload = {
      request_id: getReopenReqId(`reopen:${ticketId}:${reopenReason.trim()}`),
      reason: reopenReason.trim(),
    };
    const parsed = CitizenAction.safeParse(payload);
    if (!parsed.success) {
      setReopenError({
        code: "BAD_REQUEST",
        message: "Reason must be between 3 and 1000 characters.",
      });
      return;
    }
    if (preview) {
      setReopenMsg("Synthetic preview only: reopen request validated in memory (not persisted).");
      return;
    }
    setSubmittingReopen(true);
    const res = await postJson<{ id: string }>(`tickets/${ticketId}/reopen`, parsed.data);
    setSubmittingReopen(false);
    if ("error" in res) {
      setReopenError(res.error);
    } else {
      setReopenMsg(`Reopen request submitted (ref ${res.data.id.slice(0, 8)}).`);
      setReopenReason("");
      resetReopenReqId();
      void loadDetail();
    }
  }

  return (
    <>
        <div className="space-y-6">
          <div>
            <Link
              href={withPreview("/citizen", preview)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Citizen dashboard
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Ticket detail
              </h1>
              <CopyId id={ticketId} label="ticket ID" />
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading ticket detail and audit timeline…" />
          ) : error ? (
            <ApiErrorBanner
              error={error}
              context="Unable to load ticket detail"
              onRetry={loadDetail}
            />
          ) : detail ? (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-2">
                      <TicketStatusBadge status={detail.ticket.status} />
                      <EscalationBadge escalated={detail.ticket.escalated} />
                      <PriorityBadge priority={detail.ticket.priority} />
                    </div>
                    <CardTitle className="mt-1">
                      {CATEGORY_LABELS[detail.report.category]} ·{" "}
                      <span className="capitalize">{detail.report.city}</span> / ward{" "}
                      {detail.report.ward}
                    </CardTitle>
                    <CardDescription>{detail.report.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Original report ID
                        </dt>
                        <dd className="mt-0.5">
                          <CopyId id={detail.report.id} label="report ID" />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Coordinates ({detail.report.source})
                        </dt>
                        <dd className="mt-0.5 font-mono text-xs">
                          {detail.report.latitude.toFixed(5)},{" "}
                          {detail.report.longitude.toFixed(5)}
                          {detail.report.accuracy_m !== null
                            ? ` (±${detail.report.accuracy_m} m)`
                            : ""}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Acknowledgement deadline
                        </dt>
                        <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <TimestampText value={detail.ticket.ack_due_at} />
                          {isOverdue(
                            detail.ticket.ack_due_at,
                            detail.ticket.acknowledged_at
                          ) && <Badge variant="danger">Overdue</Badge>}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">
                          Resolution deadline
                        </dt>
                        <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <TimestampText value={detail.ticket.resolve_due_at} />
                          {isOverdue(
                            detail.ticket.resolve_due_at,
                            detail.ticket.closed_at
                          ) && <Badge variant="danger">Overdue</Badge>}
                        </dd>
                      </div>
                    </dl>

                    <div className="border-t border-border pt-3">
                      <p className="mb-2 text-xs font-medium text-muted-foreground">
                        Original hazard photo
                      </p>
                      <MediaPreviewButton
                        mediaId={detail.report.photo_id}
                        label="Load signed photo link"
                        preview={preview}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Repair proofs ({detail.proofs.length})</CardTitle>
                    <CardDescription>
                      Submitted by department staff and reviewed independently by
                      a verifier.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {detail.proofs.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No repair proofs have been submitted yet.
                      </p>
                    ) : (
                      detail.proofs.map((proof) => (
                        <div
                          key={proof.id}
                          className="space-y-2 rounded-md border border-border bg-muted/20 p-3.5 text-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                              Proof: <CopyId id={proof.id} label="proof ID" />
                            </span>
                            <ReportStatusBadge status={proof.status} />
                          </div>
                          <p className="text-foreground break-words">
                            {proof.description}
                          </p>
                          <MediaPreviewButton
                            mediaId={proof.media_id}
                            label="Load repair proof photo"
                            preview={preview}
                          />
                          {proof.review_reason && (
                            <p className="text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">
                                Verifier note:
                              </span>{" "}
                              {proof.review_reason}
                            </p>
                          )}
                          <TimestampText
                            value={proof.created_at}
                            className="block text-xs text-muted-foreground"
                          />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                {detail.escalations.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>
                        Deadline escalations ({detail.escalations.length})
                      </CardTitle>
                      <CardDescription>
                        Escalations record missed SLA deadlines separately from
                        work status.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {detail.escalations.map((esc) => (
                        <div
                          key={esc.id}
                          className="space-y-1 rounded-md border border-red-200 bg-red-50/40 p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="danger">
                              {esc.deadline_kind.toUpperCase()} · cycle {esc.cycle}
                            </Badge>
                            <Badge
                              variant={esc.source === "manual" ? "warning" : "info"}
                            >
                              source: {esc.source}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground">
                            Due: <TimestampText value={esc.due_at} /> · Recorded:{" "}
                            <TimestampText value={esc.created_at} />
                          </p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                <Card>
                  <CardHeader>
                    <CardTitle>Chronological audit timeline</CardTitle>
                    <CardDescription>
                      Displayed in your local timezone; hover any timestamp for
                      UTC ISO value.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <TicketTimeline events={detail.events} />
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <MessageSquareWarning
                        className="h-4 w-4 text-warning"
                        aria-hidden="true"
                      />
                      <CardTitle>File a complaint</CardTitle>
                    </div>
                    <CardDescription>
                      Independent of automated deadline escalations.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {complaintMsg && (
                      <Alert variant={preview ? "info" : "success"}>
                        {complaintMsg}
                      </Alert>
                    )}
                    {complaintError && (
                      <ApiErrorBanner error={complaintError} context="Complaint failed" />
                    )}
                    <form onSubmit={submitComplaint} className="space-y-3">
                      <div className="space-y-1">
                        <Label htmlFor="complaint-reason">Reason</Label>
                        <Textarea
                          id="complaint-reason"
                          placeholder="Explain the issue or delay…"
                          value={complaintReason}
                          onChange={(e) => setComplaintReason(e.target.value)}
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={submittingComplaint}
                      >
                        {submittingComplaint ? "Submitting…" : "Submit complaint"}
                      </Button>
                    </form>
                    {detail.complaints.length > 0 && (
                      <div className="border-t border-border pt-3 text-xs space-y-2">
                        <p className="font-medium text-foreground">
                          Logged complaints ({detail.complaints.length})
                        </p>
                        {detail.complaints.map((c) => (
                          <div key={c.id} className="rounded bg-muted/50 p-2">
                            <p className="text-foreground">{c.reason}</p>
                            <TimestampText
                              value={c.created_at}
                              className="text-muted-foreground"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <RotateCcw className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>Request reopen</CardTitle>
                    </div>
                    <CardDescription>
                      Available for closed tickets if a hazard persists. A
                      verifier reviews every request.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {detail.ticket.status !== "closed" ? (
                      <p className="text-xs text-muted-foreground">
                        Reopening applies only after a ticket reaches{" "}
                        <strong>Closed</strong> status.
                      </p>
                    ) : detail.reopen_requests.some(r => r.status === "pending") ? (
                      <p role="status">A reopen request is awaiting review.</p>
                    ) : (
                      <>
                        {reopenMsg && (
                          <Alert variant={preview ? "info" : "success"}>
                            {reopenMsg}
                          </Alert>
                        )}
                        {reopenError && (
                          <ApiErrorBanner error={reopenError} context="Reopen failed" />
                        )}
                        <form onSubmit={submitReopen} className="space-y-3">
                          <div className="space-y-1">
                            <Label htmlFor="reopen-reason">Reason</Label>
                            <Textarea
                              id="reopen-reason"
                              placeholder="Describe why this closed ticket should be reopened…"
                              value={reopenReason}
                              onChange={(e) => setReopenReason(e.target.value)}
                            />
                          </div>
                          <Button
                            type="submit"
                            size="sm"
                            className="w-full"
                            disabled={submittingReopen}
                          >
                            {submittingReopen ? "Submitting…" : "Request reopen"}
                          </Button>
                        </form>
                      </>
                    )}
                    {detail.reopen_requests.length > 0 && (
                      <div className="border-t border-border pt-3 text-xs space-y-2">
                        <p className="font-medium text-foreground">
                          Reopen history ({detail.reopen_requests.length})
                        </p>
                        {detail.reopen_requests.map((rr) => (
                          <div key={rr.id} className="rounded bg-muted/50 p-2 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium capitalize">{rr.status}</span>
                              <TimestampText
                                value={rr.created_at}
                                className="text-muted-foreground"
                              />
                            </div>
                            <p>{rr.reason}</p>
                            {rr.review_reason && (
                              <p className="text-muted-foreground">
                                Verifier: {rr.review_reason}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}
        </div>
    </>
  );
}

export default function CitizenTicketDetailPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading ticket detail…" />}>
      <Workspace role="citizen" content={CitizenTicketDetailContent} />
    </Suspense>
  );
}
