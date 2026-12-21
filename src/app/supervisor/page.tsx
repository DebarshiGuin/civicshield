"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, MessageSquareWarning, RefreshCw } from "lucide-react";
import type { Catalog, Ticket, TicketDetail } from "@/lib/contracts";
import { isOverdue, isPreviewParam } from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import { useSession } from "@/lib/ui/use-session";
import { getPreviewDetail, uiCatalog, uiTickets } from "@/fixtures/ui";
import { AppShell, RoleGate } from "@/components/shared/shell";
import {
  ApiErrorBanner,
  CopyId,
  EmptyState,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { TicketTimeline } from "@/components/shared/ticket-timeline";
import { ManualAssignForm } from "@/components/management/assign-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function SupervisorContent() {
  const searchParams = useSearchParams();
  const preview = isPreviewParam(searchParams.get("preview"));
  const { identity, loading: sessionLoading, error: sessionError, refresh: refreshSession, logout } =
    useSession({ preview, previewRole: "supervisor" });

  const initialEscalated = preview ? uiTickets.filter((t) => t.escalated) : [];
  const [tickets, setTickets] = useState<Ticket[]>(initialEscalated);
  const [catalog, setCatalog] = useState<Catalog | null>(preview ? uiCatalog : null);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(
    initialEscalated[0]?.id ?? null
  );
  const [detail, setDetail] = useState<TicketDetail | null>(
    preview && initialEscalated[0]
      ? getPreviewDetail(initialEscalated[0].id)
      : null
  );
  const [detailError, setDetailError] = useState<{ code: string; message: string } | null>(null);

  const loadData = useCallback(async () => {
    if (preview) {
      const escalated = uiTickets.filter((t) => t.escalated);
      setTickets(escalated);
      setCatalog(uiCatalog);
      setSelectedId((prev) => prev ?? escalated[0]?.id ?? null);
      setError(null);
      setLoading(false);
      return;
    }
    if (!identity) return;
    setLoading(true);
    setError(null);
    const [tRes, cRes] = await Promise.all([
      safeApi<Ticket[]>("tickets"),
      safeApi<Catalog>("catalog"),
    ]);
    if ("error" in tRes) {
      setError(tRes.error);
    } else {
      setTickets(tRes.data);
      setSelectedId((prev) => prev ?? tRes.data[0]?.id ?? null);
    }
    if ("data" in cRes) setCatalog(cRes.data);
    setLoading(false);
  }, [identity, preview]);

  const loadDetail = useCallback(
    async (ticketId: string) => {
      setDetailError(null);
      if (preview) {
        setDetail(getPreviewDetail(ticketId));
        return;
      }
      const res = await safeApi<TicketDetail>(`tickets/${ticketId}`);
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
      const [tRes, cRes] = await Promise.all([
        safeApi<Ticket[]>("tickets"),
        safeApi<Catalog>("catalog"),
      ]);
      if (!active) return;
      if ("error" in tRes) {
        setError(tRes.error);
      } else {
        setTickets(tRes.data);
        setSelectedId((prev) => prev ?? tRes.data[0]?.id ?? null);
        setError(null);
      }
      if ("data" in cRes) setCatalog(cRes.data);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [preview, sessionLoading, identity]);

  useEffect(() => {
    if (!selectedId || preview || !identity) return;
    let active = true;
    (async () => {
      const res = await safeApi<TicketDetail>(`tickets/${selectedId}`);
      if (!active) return;
      if ("data" in res) {
        setDetail(res.data);
        setDetailError(null);
      } else {
        setDetail(null);
        setDetailError(res.error);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedId, preview, identity]);

  const effectiveLoading = !preview && !sessionLoading && !identity ? false : loading;

  const selectedTicket = tickets.find((t) => t.id === selectedId) ?? null;

  return (
    <AppShell identity={identity} preview={preview} onLogout={logout}>
      <RoleGate
        identity={identity}
        loading={sessionLoading}
        error={sessionError}
        requiredRole="supervisor"
        preview={preview}
        onRetry={refreshSession}
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Supervisor escalation console
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Tracks escalated tickets (missed acknowledgement or resolution
                deadlines) and independent citizen complaints.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </div>

          {error && (
            <ApiErrorBanner error={error} context="Failed to load supervisor queue" onRetry={loadData} />
          )}

          {effectiveLoading ? (
            <LoadingState label="Loading escalated tickets…" />
          ) : tickets.length === 0 ? (
            <EmptyState
              title="No escalated tickets"
              description="Escalated tickets (and complaint-linked tickets once Stage B is enabled) appear here."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-5">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-danger" aria-hidden="true" />
                    <CardTitle>Escalated queue ({tickets.length})</CardTitle>
                  </div>
                  <CardDescription>
                    Escalation flags are independent of ticket workflow status.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {tickets.map((t) => {
                    const active = t.id === selectedId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(t.id);
                          if (preview) {
                            setDetail(getPreviewDetail(t.id));
                            setDetailError(null);
                          }
                        }}
                        className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? "border-primary bg-emerald-50/40"
                            : "border-border bg-surface hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TicketStatusBadge status={t.status} />
                          <EscalationBadge escalated={t.escalated} />
                          <PriorityBadge priority={t.priority} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                          <CopyId id={t.id} label="ticket ID" />
                          {isOverdue(t.resolve_due_at, t.closed_at) && (
                            <Badge variant="danger">Resolution overdue</Badge>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </CardContent>
              </Card>

              <div className="space-y-6 lg:col-span-3">
                {selectedTicket ? (
                  <>
                    <Card>
                      <CardHeader>
                        <div className="flex flex-wrap items-center gap-2">
                          <TicketStatusBadge status={selectedTicket.status} />
                          <EscalationBadge escalated={selectedTicket.escalated} />
                        </div>
                        <CardTitle className="mt-1">
                          Escalations &amp; complaints
                        </CardTitle>
                        <CardDescription>
                          Ticket <CopyId id={selectedTicket.id} label="ticket ID" />
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-5">
                        {detailError ? (
                          <ApiErrorBanner error={detailError} context="Detail unavailable" />
                        ) : detail ? (
                          <>
                            <div className="space-y-2">
                              <h3 className="text-sm font-semibold text-foreground">
                                Deadline escalations ({detail.escalations.length})
                              </h3>
                              {detail.escalations.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                  No escalation events recorded.
                                </p>
                              ) : (
                                detail.escalations.map((esc) => (
                                  <div
                                    key={esc.id}
                                    className="rounded-md border border-red-200 bg-red-50/50 p-3 text-xs space-y-1"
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
                                      Due: <TimestampText value={esc.due_at} /> · Logged:{" "}
                                      <TimestampText value={esc.created_at} />
                                    </p>
                                  </div>
                                ))
                              )}
                            </div>

                            <div className="space-y-2 border-t border-border pt-4">
                              <div className="flex items-center gap-1.5">
                                <MessageSquareWarning
                                  className="h-4 w-4 text-warning"
                                  aria-hidden="true"
                                />
                                <h3 className="text-sm font-semibold text-foreground">
                                  Citizen complaints ({detail.complaints.length})
                                </h3>
                              </div>
                              {detail.complaints.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                  No complaints filed against this ticket.
                                </p>
                              ) : (
                                detail.complaints.map((c) => (
                                  <div
                                    key={c.id}
                                    className="rounded-md border border-border bg-muted/30 p-3 text-xs space-y-1"
                                  >
                                    <p className="text-sm text-foreground">{c.reason}</p>
                                    <TimestampText
                                      value={c.created_at}
                                      className="text-muted-foreground"
                                    />
                                  </div>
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
                        ) : (
                          <LoadingState label="Loading escalation details…" />
                        )}
                      </CardContent>
                    </Card>

                    {catalog && (
                      <Card>
                        <CardHeader>
                          <CardTitle>Manual reassignment</CardTitle>
                          <CardDescription>
                            Supervisors may manually assign tickets only within
                            authorized escalated scope (enforced server-side).
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <ManualAssignForm
                            key={selectedTicket.id}
                            ticket={selectedTicket}
                            departments={catalog.departments}
                            preview={preview}
                            onAssigned={() => {
                              void loadData();
                              void loadDetail(selectedTicket.id);
                            }}
                          />
                        </CardContent>
                      </Card>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </RoleGate>
    </AppShell>
  );
}

export default function SupervisorPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading supervisor console…" />}>
      <SupervisorContent />
    </Suspense>
  );
}
