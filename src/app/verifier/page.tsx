"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RefreshCw, ClipboardCheck, ShieldCheck } from "lucide-react";
import type { Report, Ticket, TicketDetail } from "@/lib/contracts";
import { isPreviewParam } from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import { useSession } from "@/lib/ui/use-session";
import { getPreviewDetail, uiReports, uiTickets } from "@/fixtures/ui";
import { AppShell, RoleGate } from "@/components/shared/shell";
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
import { TicketTimeline } from "@/components/shared/ticket-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function VerifierContent() {
  const searchParams = useSearchParams();
  const preview = isPreviewParam(searchParams.get("preview"));
  const { identity, loading: sessionLoading, error: sessionError, refresh: refreshSession, logout } =
    useSession({ preview, previewRole: "verifier" });

  const [reports, setReports] = useState<Report[]>(preview ? uiReports : []);
  const [tickets, setTickets] = useState<Ticket[]>(preview ? uiTickets : []);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<{ code: string; message: string } | null>(null);

  const loadData = useCallback(async () => {
    if (preview) {
      setReports(uiReports);
      setTickets(uiTickets);
      setError(null);
      setLoading(false);
      return;
    }
    if (!identity) return;
    setLoading(true);
    setError(null);
    const [rRes, tRes] = await Promise.all([
      safeApi<Report[]>("reports"),
      safeApi<Ticket[]>("tickets"),
    ]);
    if ("error" in rRes) {
      setError(rRes.error);
    } else if ("error" in tRes) {
      setError(tRes.error);
    } else {
      setReports(rRes.data);
      setTickets(tRes.data);
    }
    setLoading(false);
  }, [identity, preview]);

  const loadTicketDetail = useCallback(
    async (ticketId: string) => {
      setSelectedTicketId(ticketId);
      setDetailError(null);
      if (preview) {
        const d = getPreviewDetail(ticketId);
        if (d) {
          setDetail(d);
        } else {
          setDetail(null);
          setDetailError({ code: "NOT_FOUND", message: "No synthetic detail found." });
        }
        return;
      }
      setDetailLoading(true);
      const res = await safeApi<TicketDetail>(`tickets/${ticketId}`);
      setDetailLoading(false);
      if ("data" in res) {
        setDetail(res.data);
      } else {
        setDetail(null);
        setDetailError(res.error);
      }
    },
    [preview]
  );

  useEffect(() => {
    if (preview || sessionLoading || !identity) return;
    let active = true;
    (async () => {
      const [rRes, tRes] = await Promise.all([
        safeApi<Report[]>("reports"),
        safeApi<Ticket[]>("tickets"),
      ]);
      if (!active) return;
      if ("error" in rRes) {
        setError(rRes.error);
      } else if ("error" in tRes) {
        setError(tRes.error);
      } else {
        setReports(rRes.data);
        setTickets(tRes.data);
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [preview, sessionLoading, identity]);

  const effectiveLoading = !preview && !sessionLoading && !identity ? false : loading;

  const pendingReports = reports.filter((r) => r.status === "pending");
  const reviewableTickets = tickets.filter(
    (t) => t.status === "proof_pending" || t.status === "closed"
  );

  return (
    <AppShell identity={identity} preview={preview} onLogout={logout}>
      <RoleGate
        identity={identity}
        loading={sessionLoading}
        error={sessionError}
        requiredRole="verifier"
        preview={preview}
        onRetry={refreshSession}
      >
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

          {effectiveLoading ? (
            <LoadingState label="Loading pending reports and tickets…" />
          ) : (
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
                            onClick={() => void loadTicketDetail(t.id)}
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
                              <CopyId id={t.id} label="ticket ID" />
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
                          onRetry={() => void loadTicketDetail(selectedTicketId)}
                        />
                      ) : detail ? (
                        <>
                          <div className="space-y-2">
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
                                  proof={p}
                                  preview={preview}
                                  onReviewed={() => {
                                    void loadTicketDetail(detail.ticket.id);
                                    void loadData();
                                  }}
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
                                  request={rr}
                                  preview={preview}
                                  onReviewed={() => {
                                    void loadTicketDetail(detail.ticket.id);
                                    void loadData();
                                  }}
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
      </RoleGate>
    </AppShell>
  );
}

export default function VerifierPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading verifier workspace…" />}>
      <VerifierContent />
    </Suspense>
  );
}
