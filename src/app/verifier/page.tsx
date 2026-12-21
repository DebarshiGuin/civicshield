"use client";

import React, { Suspense, useState } from "react";
import { RefreshCw, ClipboardCheck, ShieldCheck } from "lucide-react";
import { transitions } from "@/lib/contracts/permissions";
import { Workspace } from "@/components/shared/shell";
import { type WorkspaceProps, useQueue, useTicketDetail } from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  CopyId,
  EmptyState,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  StatGrid,
  TicketStatusBadge,
} from "@/components/shared/status";
import {
  ProofReviewForm,
  ReopenReviewForm,
  ReportReviewItem,
} from "@/components/verifier/review-card";
import { ReportSummary, TicketTimeline } from "@/components/shared/ticket-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function VerifierContent(props: WorkspaceProps) {
  const { preview } = props;
  const { reports, tickets, revision, loading, error, reload: loadData } = useQueue(props);
  const [choice, setChoice] = useState<string | null>(null);


  const pendingReports = reports.filter((r) => r.status === "pending");
  const reviewableTickets = tickets.filter(
    (t) => t.status === "proof_pending" || t.status === "closed"
  );

  const selectedTicketId = reviewableTickets.find(t => t.id === choice)?.id ?? null;
  const { detail, loading: detailLoading, error: detailError, reload: retryDetail } =
    useTicketDetail(selectedTicketId, props, revision);

  return (
    <>
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Verifier review queue
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Independent verification for pending citizen reports, repair
                proofs (<code className="text-xs">proof_id</code>), and reopen
                requests (<code className="text-xs">reopen_id</code>). Every
                decision requires a written reason.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh queues
            </Button>
          </div>

          {error && (
            <ApiErrorBanner error={error} context="Failed to load verifier queues" onRetry={loadData} />
          )}

          {error ? null : loading ? (
            <LoadingState label="Loading pending reports and tickets…" />
          ) : (
            <div className="space-y-6">
              <StatGrid
                items={[
                  {
                    label: "Pending reports",
                    value: pendingReports.length,
                    tone: pendingReports.length > 0 ? "warning" : "default",
                  },
                  {
                    label: "Proof pending",
                    value: tickets.filter((t) => t.status === "proof_pending").length,
                    tone: tickets.some((t) => t.status === "proof_pending") ? "warning" : "default",
                  },
                  {
                    label: "Closed tickets",
                    value: tickets.filter((t) => t.status === "closed").length,
                    tone: "success",
                  },
                  {
                    label: "Escalated",
                    value: tickets.filter((t) => t.escalated).length,
                    tone: tickets.some((t) => t.escalated) ? "danger" : "default",
                  },
                ]}
              />
              <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle>Pending reports ({pendingReports.length})</CardTitle>
                  </div>
                  <CardDescription>
                    Atomic approval creates one hazard and ticket per original
                    report (exact city/ward/category routing).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingReports.length === 0 ? (
                    <EmptyState
                      title="No pending reports"
                      description="All submitted reports have been reviewed or none are queued."
                    />
                  ) : (
                    pendingReports.map((report) => (
                      <ReportReviewItem
                        key={report.id}
                        report={report}
                        preview={preview}
                        onReviewed={loadData}
                      />
                    ))
                  )}
                </CardContent>
              </Card>

              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>
                        Proof &amp; reopen review ({reviewableTickets.length})
                      </CardTitle>
                    </div>
                    <CardDescription>
                      Select a <code className="text-xs">proof_pending</code> or{" "}
                      <code className="text-xs">closed</code> ticket to inspect
                      explicit proof and reopen records.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {reviewableTickets.length === 0 ? (
                      <EmptyState
                        title="No tickets awaiting proof or reopen review"
                        description="Tickets in proof_pending or closed status appear here."
                      />
                    ) : (
                      reviewableTickets.map((t) => {
                        const selected = selectedTicketId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setChoice(t.id)}
                            className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer ${
                              selected
                                ? "border-primary bg-emerald-50/40"
                                : "border-border bg-surface hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <TicketStatusBadge status={t.status} />
                                <EscalationBadge escalated={t.escalated} />
                                <PriorityBadge priority={t.priority} />
                              </div>
                              <span className="font-mono text-xs">{t.id.slice(0, 8)}…{t.id.slice(-4)}</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                {selectedTicketId && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Selected ticket review detail</CardTitle>
                      <CardDescription>
                        Ticket <CopyId id={selectedTicketId} label="ticket ID" />
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      {detailLoading ? (
                        <LoadingState label="Loading ticket detail…" />
                      ) : detailError ? (
                        <ApiErrorBanner
                          error={detailError}
                          context="Unable to load ticket review detail"
                          onRetry={retryDetail}
                        />
                      ) : detail ? (
                        <>
                          <ReportSummary report={detail.report} preview={preview} />
                          <div className="space-y-2 border-t border-border pt-4">
                            <h3 className="text-sm font-semibold text-foreground">
                              Proof submissions ({detail.proofs.length})
                            </h3>
                            {detail.proofs.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                No proofs attached to this ticket.
                              </p>
                            ) : (
                              detail.proofs.map((p) => (
                                <ProofReviewForm
                                  key={p.id}
                                  ticketId={detail.ticket.id}
                                  canReview={detail.ticket.status === transitions.acceptProof.from[0] && p.uploader_id !== props.identity.id}
                                  proof={p}
                                  preview={preview}
                                  onReviewed={loadData}
                                />
                              ))
                            )}
                          </div>

                          <div className="space-y-2 border-t border-border pt-4">
                            <h3 className="text-sm font-semibold text-foreground">
                              Reopen requests ({detail.reopen_requests.length})
                            </h3>
                            {detail.reopen_requests.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                No reopen requests on this ticket.
                              </p>
                            ) : (
                              detail.reopen_requests.map((rr) => (
                                <ReopenReviewForm
                                  key={rr.id}
                                  ticketId={detail.ticket.id}
                                  canReview={detail.ticket.status === transitions.approveReopen.from[0]}
                                  request={rr}
                                  preview={preview}
                                  onReviewed={loadData}
                                />
                              ))
                            )}
                          </div>

                          <div className="space-y-2 border-t border-border pt-4">
                            <h3 className="text-sm font-semibold text-foreground">
                              Audit timeline
                            </h3>
                            <TicketTimeline events={detail.events} />
                          </div>
                        </>
                      ) : null}
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
            </div>
          )}
        </div>
    </>
  );
}

export default function VerifierPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading verifier workspace…" />}>
      <Workspace role="verifier" content={VerifierContent} />
    </Suspense>
  );
}
