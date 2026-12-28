"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, MessageSquareWarning, RotateCcw } from "lucide-react";
import { CitizenAction } from "@/lib/contracts";
import { CATEGORY_LABELS, cityLabel, isOverdue } from "@/lib/ui/format";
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
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

function CitizenTicketDetailContent(props: WorkspaceProps) {
  const { getRequestId: getComplaintReqId, reset: resetComplaintReqId } =
    useRequestId();
  const { getRequestId: getReopenReqId, reset: resetReopenReqId } =
    useRequestId();

  const { id: ticketId } = useParams<{ id: string }>();
  const { detail, loading, error, reload } = useTicketDetail(ticketId, props);

  const [complaintReason, setComplaintReason] = useState("");
  const [complaintMsg, setComplaintMsg] = useState<string | null>(null);
  const [complaintError, setComplaintError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  const [reopenReason, setReopenReason] = useState("");
  const [reopenMsg, setReopenMsg] = useState<string | null>(null);
  const [reopenError, setReopenError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [submittingReopen, setSubmittingReopen] = useState(false);

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (submittingComplaint) return;
    setComplaintError(null);
    setComplaintMsg(null);
    const parsed = CitizenAction.safeParse({
      request_id: getComplaintReqId(
        `complaint:${ticketId}:${complaintReason.trim()}`
      ),
      reason: complaintReason.trim(),
    });
    if (!parsed.success) {
      setComplaintError({
        code: "BAD_REQUEST",
        message: "Reason must be between 3 and 1000 characters.",
      });
      return;
    }
    setSubmittingComplaint(true);
    const res = await postJson<{ id: string }>(
      `tickets/${ticketId}/complaints`,
      parsed.data
    );
    setSubmittingComplaint(false);
    if ("error" in res) {
      setComplaintError(res.error);
    } else {
      setComplaintMsg(`Complaint recorded (ref ${res.data.id.slice(0, 8)}).`);
      setComplaintReason("");
      resetComplaintReqId();
      reload();
    }
  }

  async function submitReopen(e: React.FormEvent) {
    e.preventDefault();
    if (submittingReopen) return;
    setReopenError(null);
    setReopenMsg(null);
    const parsed = CitizenAction.safeParse({
      request_id: getReopenReqId(`reopen:${ticketId}:${reopenReason.trim()}`),
      reason: reopenReason.trim(),
    });
    if (!parsed.success) {
      setReopenError({
        code: "BAD_REQUEST",
        message: "Reason must be between 3 and 1000 characters.",
      });
      return;
    }
    setSubmittingReopen(true);
    const res = await postJson<{ id: string }>(
      `tickets/${ticketId}/reopen`,
      parsed.data
    );
    setSubmittingReopen(false);
    if ("error" in res) {
      setReopenError(res.error);
    } else {
      setReopenMsg(
        `Reopen request submitted (ref ${res.data.id.slice(0, 8)}).`
      );
      setReopenReason("");
      resetReopenReqId();
      reload();
    }
  }

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      {complaintMsg && <Alert variant="success">{complaintMsg}</Alert>}
      {reopenMsg && <Alert variant="success">{reopenMsg}</Alert>}
      <div>
        <Link
          href="/citizen"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to My reports
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-heading sm:text-2xl">
            Ticket detail
          </h1>
          <CopyId id={ticketId} label="ticket ID" />
          {detail && (
            <a href="#ticket-actions" className="ml-auto inline-flex min-h-10 items-center text-sm font-medium text-primary lg:hidden">
              Ticket actions
            </a>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading ticket detail…" />
      ) : error ? (
        <ApiErrorBanner
          error={error}
          context="Unable to load ticket detail"
          onRetry={reload}
        />
      ) : detail ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
          <div className="min-w-0 space-y-5">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <TicketStatusBadge status={detail.ticket.status} />
                  <EscalationBadge escalated={detail.ticket.escalated} />
                  <PriorityBadge priority={detail.ticket.priority} />
                </div>
                <CardTitle className="mt-1 text-base sm:text-lg">
                  {CATEGORY_LABELS[detail.ticket.category ?? detail.report.approved_category ?? detail.report.category]} ·{" "}
                  {cityLabel(detail.report.city)} / ward {detail.report.ward}
                </CardTitle>
                {(detail.ticket.category ?? detail.report.approved_category ?? detail.report.category) !== detail.report.category &&
                  <p className="text-sm text-muted-foreground">Submitted as {CATEGORY_LABELS[detail.report.category]}</p>}
                <CardDescription className="text-sm leading-6 text-foreground">{detail.report.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <dl className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Original report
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
                      ) && <Badge variant="danger">{detail.ticket.acknowledged_at ? "Acknowledged late" : "Overdue"}</Badge>}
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
                      ) && <Badge variant="danger">{detail.ticket.closed_at ? "Closed late" : "Overdue"}</Badge>}
                    </dd>
                  </div>
                </dl>

                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Original hazard photo
                  </p>
                  <MediaPreviewButton
                    mediaId={detail.report.photo_id}
                    label="Load photo"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Repair proofs ({detail.proofs.length})</CardTitle>
                <CardDescription>
                  Each repair needs independent verification.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.proofs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No repair proofs submitted yet.
                  </p>
                ) : (
                  detail.proofs.map((proof) => (
                    <div
                      key={proof.id}
                      className="space-y-2 border-t border-border pt-4 text-sm first:border-t-0 first:pt-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          Proof: <CopyId id={proof.id} label="proof ID" />
                        </span>
                        <ReportStatusBadge status={proof.status} />
                      </div>
                      <p className="break-words">{proof.description}</p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {detail.report.photo_id && (
                          <div className="space-y-2">
                            <p className="font-medium">Before</p>
                            <MediaPreviewButton mediaId={detail.report.photo_id} label="Compare original" />
                          </div>
                        )}
                        <div className="space-y-2">
                          <p className="font-medium">After</p>
                          <MediaPreviewButton mediaId={proof.media_id} label="Load proof photo" />
                        </div>
                      </div>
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
                </CardHeader>
                <CardContent className="space-y-2">
                  {detail.escalations.map((esc) => (
                    <div
                      key={esc.id}
                      className="space-y-1 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3 text-xs"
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
                <CardTitle>Audit timeline</CardTitle>
                <CardDescription>
                  Events in chronological order, with local and UTC times.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TicketTimeline events={detail.events} />
              </CardContent>
            </Card>
          </div>

          <div id="ticket-actions" className="min-w-0 scroll-mt-20 space-y-5">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <MessageSquareWarning
                    className="h-4 w-4 text-warning"
                    aria-hidden="true"
                  />
                  <CardTitle>Complaint</CardTitle>
                </div>
                <CardDescription>
                  Flag a delay or a problem with the repair.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {complaintError && (
                  <ApiErrorBanner
                    error={complaintError}
                    context="Complaint failed"
                  />
                )}
                <form onSubmit={submitComplaint} className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="complaint-reason">Complaint reason</Label>
                    <Textarea
                      id="complaint-reason"
                      placeholder="Explain the issue or delay…"
                      value={complaintReason}
                      disabled={submittingComplaint}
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
                  <div className="space-y-2 border-t border-border pt-3 text-xs">
                    <p className="font-medium text-foreground">
                      Logged complaints ({detail.complaints.length})
                    </p>
                    {detail.complaints.map((c) => (
                      <div key={c.id} className="rounded bg-surface-muted p-2">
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
                  <RotateCcw
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>Request reopen</CardTitle>
                </div>
                {detail.ticket.status === "closed" && (
                  <CardDescription>
                    Request a new review if the hazard has returned.
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.ticket.status !== "closed" ? (
                  <p className="text-xs text-muted-foreground">
                    Reopening is available only after a ticket is closed.
                  </p>
                ) : detail.reopen_requests.some((r) => r.status === "pending") ? (
                  <p role="status" className="text-sm text-foreground">
                    A reopen request is awaiting review.
                  </p>
                ) : (
                  <>
                    {reopenError && (
                      <ApiErrorBanner
                        error={reopenError}
                        context="Reopen failed"
                      />
                    )}
                    <form onSubmit={submitReopen} className="space-y-3">
                      <div className="space-y-1">
                        <Label htmlFor="reopen-reason">Reason to reopen</Label>
                        <Textarea
                          id="reopen-reason"
                          placeholder="Describe why this ticket should be reopened…"
                          value={reopenReason}
                          disabled={submittingReopen}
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
                  <div className="space-y-2 border-t border-border pt-3 text-xs">
                    <p className="font-medium text-foreground">
                      Reopen history ({detail.reopen_requests.length})
                    </p>
                    {detail.reopen_requests.map((rr) => (
                      <div
                        key={rr.id}
                        className="space-y-1 rounded bg-surface-muted p-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium capitalize">
                            {rr.status}
                          </span>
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
  );
}

export function CitizenTicketDetailClient() {
  return <Workspace role="citizen" content={CitizenTicketDetailContent} />;
}
