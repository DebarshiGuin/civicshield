"use client";

import { matchesTicket, QueueHeader, QueueSearch, TicketQueue } from "./queue";
import React, { useMemo, useState } from "react";
import { ClipboardCheck, ShieldCheck } from "lucide-react";
import { transitions } from "@/lib/contracts/permissions";
import { cityLabel } from "@/lib/ui/format";
import { AuthorityWorkspace } from "@/components/authority/authority-shell";
import {
  type WorkspaceProps,
  useQueue,
  useTicketDetail,
} from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  CopyId,
  EmptyState,
  LoadingState,
} from "@/components/shared/status";
import {
  ProofReviewForm,
  ReopenReviewForm,
  ReportReviewItem,
} from "@/components/verifier/review-card";
import {
  ReportSummary,
  TicketTimeline,
} from "@/components/shared/ticket-timeline";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";

function VerifierContent(props: WorkspaceProps) {
  const queue = useQueue(props);
  const {
    reopens,
    reports,
    tickets,
    revision,
    loading,
    error,
    reload,
  } = queue;
  const [choice, setChoice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [ticketFilter, setTicketFilter] = useState<
    "all" | "proof_pending" | "reopen_pending" | "closed"
  >("all");

  const query = search.trim().toLowerCase();

  const pendingReports = useMemo(
    () =>
      reports
        .filter((r) => r.status === "pending")
        .filter(
          (r) =>
            !query ||
            r.id.toLowerCase().includes(query) ||
            r.description.toLowerCase().includes(query) ||
            r.city.toLowerCase().includes(query) ||
            cityLabel(r.city).toLowerCase().includes(query) ||
            r.category.toLowerCase().includes(query)
        ),
    [reports, query]
  );

  const reviewableTickets = useMemo(
    () =>
      tickets
        .filter((t) =>
          ticketFilter === "all"
            ? t.status === "proof_pending" || t.status === "closed"
            : ticketFilter === "reopen_pending" ? reopens.some(r=>r.id === t.id) : t.status === ticketFilter
        )
        .filter((t) => !query || matchesTicket(t, query)),
    [tickets, reopens, ticketFilter, query]
  );

  const selectedTicketId =
    reviewableTickets.find((t) => t.id === choice)?.id ?? null;
  const {
    detail,
    loading: detailLoading,
    error: detailError,
    reload: retryDetail,
  } = useTicketDetail(selectedTicketId, props, revision);

  return (
    <div className="space-y-5">
      <QueueHeader
        title="Verifier queue"
        description="Decide which reports to approve, then review repairs and reopen requests."
        queue={queue}
      />
      <QueueSearch
        label="Search reports or tickets"
        placeholder="Search ID, category, city or description"
        value={search}
        onChange={setSearch}
      >
        <Select
          aria-label="Filter ticket status"
          value={ticketFilter}
          onChange={(e) =>
            setTicketFilter(
              e.target.value as "all" | "proof_pending" | "reopen_pending" | "closed"
            )
          }
        >
          <option value="all">Proof pending &amp; closed</option>
          <option value="proof_pending">Proof pending only</option>
          <option value="reopen_pending">Reopen pending only</option>
          <option value="closed">Closed only</option>
        </Select>
      </QueueSearch>

      {error && (
        <ApiErrorBanner
          error={error}
          context="Failed to load verifier queues"
          onRetry={reload}
        />
      )}

      {error ? null : loading ? (
        <LoadingState label="Loading pending reports and tickets…" />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {reviewableTickets.length > 0 && (
            <a href="#review-tickets" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-primary lg:hidden">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Jump to proof and reopen requests
            </a>
          )}
          <Card className="min-w-0">
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardCheck
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>Pending reports ({pendingReports.length})</CardTitle>
              </div>
              <CardDescription>
                Approval creates a ticket. Public visibility is optional.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border p-0 sm:p-0">
              {pendingReports.length === 0 ? (
                <EmptyState
                  title="No pending reports"
                  description={queue.hasMore ? "No matches on loaded pages. Load more to continue searching." : "No pending reports match the current filter."}
                />
              ) : (
                pendingReports.map((report) => (
                  <ReportReviewItem
                    key={report.id}
                    report={report}
                    onReviewed={queue.completed}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <div className="min-w-0 space-y-5">
            <Card id="review-tickets" className="scroll-mt-20">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>
                    Proof &amp; reopen review ({reviewableTickets.length})
                  </CardTitle>
                </div>
                <CardDescription>
                  Choose a ticket to inspect the evidence and history.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 sm:p-0">
                {reviewableTickets.length === 0 ? (
                  <EmptyState
                    title="No tickets awaiting review"
                    description={queue.hasMore ? "No matches on loaded pages. Load more to continue searching." : "No tickets match the current filter."}
                  />
                ) : (
                  <TicketQueue
                    label="Proof and reopening tickets"
                    tickets={reviewableTickets}
                    selected={selectedTicketId}
                    onSelect={setChoice}
                  />
                )}
              </CardContent>
            </Card>

            {selectedTicketId && (
              <Card>
                <CardHeader>
                  <CardTitle>Selected ticket</CardTitle>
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
                      <ReportSummary report={detail.report} />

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
                              canReview={
                                detail.ticket.status ===
                                  transitions.acceptProof.from[0] &&
                                p.uploader_id !== props.identity.id
                              }
                              proof={p}
                              onReviewed={queue.completed}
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
                              canReview={
                                detail.ticket.status ===
                                transitions.approveReopen.from[0]
                              }
                              request={rr}
                              onReviewed={queue.completed}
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
      )}
    </div>
  );
}

export function AuthorityVerifierClient() {
  return <AuthorityWorkspace role="verifier" content={VerifierContent} />;
}
