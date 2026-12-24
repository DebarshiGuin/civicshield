"use client";

import React, { useMemo, useState } from "react";
import { ClipboardCheck, RefreshCw, ShieldCheck } from "lucide-react";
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
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  TicketStatusBadge,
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

function VerifierContent(props: WorkspaceProps) {
  const {
    reports,
    tickets,
    revision,
    loading,
    error,
    reload,
    hasMore,
    loadingMore,
    loadMore,
  } = useQueue(props);
  const [choice, setChoice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [ticketFilter, setTicketFilter] = useState<
    "all" | "proof_pending" | "closed"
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
            : t.status === ticketFilter
        )
        .filter((t) => !query || t.id.toLowerCase().includes(query)),
    [tickets, ticketFilter, query]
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-heading sm:text-2xl">
            Verifier queue
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review incoming reports, approve public map publication, and verify
            repair proofs and reopen requests independently.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={reload}
            disabled={loading}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          {hasMore && (
            <Button
              variant="outline"
              size="sm"
              disabled={loadingMore}
              onClick={loadMore}
            >
              {loadingMore ? "Loading…" : "Load older records"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Input
          aria-label="Search reports or tickets"
          placeholder="Search ID, category, city, or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:col-span-2"
        />
        <Select
          aria-label="Filter ticket status"
          value={ticketFilter}
          onChange={(e) =>
            setTicketFilter(
              e.target.value as "all" | "proof_pending" | "closed"
            )
          }
        >
          <option value="all">Proof pending &amp; closed</option>
          <option value="proof_pending">Proof pending only</option>
          <option value="closed">Closed only</option>
        </Select>
      </div>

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
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardCheck
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>Pending reports ({pendingReports.length})</CardTitle>
              </div>
              <CardDescription>
                Approval creates one ticket and optionally publishes a
                generalized hazard marker to the public map.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingReports.length === 0 ? (
                <EmptyState
                  title="No pending reports"
                  description="No pending reports match the current filter."
                />
              ) : (
                pendingReports.map((report) => (
                  <ReportReviewItem
                    key={report.id}
                    report={report}
                    onReviewed={reload}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card>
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
                  Select a ticket to inspect proof submissions or reopen
                  requests.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {reviewableTickets.length === 0 ? (
                  <EmptyState
                    title="No tickets awaiting review"
                    description="No tickets match the current filter."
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
                        className={`w-full cursor-pointer rounded-md border p-3 text-left transition-colors ${
                          selected
                            ? "border-primary bg-selected-bg"
                            : "border-border bg-surface hover:bg-surface-muted"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TicketStatusBadge status={t.status} />
                            <EscalationBadge escalated={t.escalated} />
                            <PriorityBadge priority={t.priority} />
                          </div>
                          <span className="font-mono text-xs text-muted-foreground">
                            {t.id.slice(0, 8)}…{t.id.slice(-4)}
                          </span>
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
                              onReviewed={reload}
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
                              onReviewed={reload}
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
