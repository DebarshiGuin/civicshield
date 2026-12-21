"use client";

import React, { Suspense, useState } from "react";
import { AlertTriangle, MessageSquareWarning, RefreshCw } from "lucide-react";
import { isOverdue } from "@/lib/ui/format";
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
  TimestampText,
} from "@/components/shared/status";
import { ReportSummary, TicketTimeline } from "@/components/shared/ticket-timeline";
import { canReassign, ManualAssignForm } from "@/components/management/assign-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function SupervisorContent(props: WorkspaceProps) {
  const { preview } = props;
  const { tickets, catalog, revision, loading, error, reload: loadData } = useQueue(props);
  const [choice, setSelectedId] = useState<string | null>(null);
  const selected = tickets.find(t => t.id === choice) ?? tickets[0];
  const selectedId = selected?.id ?? null;
  const { detail, loading: detailLoading, error: detailError } = useTicketDetail(selectedId, props, revision);
  const selectedTicket = detail?.ticket ?? selected;




  return (
    <>
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Supervisor escalation console
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Tracks escalated tickets (missed acknowledgement or resolution
                deadlines) and tickets with citizen complaints.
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

          {error ? null : loading ? (
            <LoadingState label="Loading supervisor queue…" />
          ) : tickets.length === 0 ? (
            <EmptyState
              title="No escalations or complaints"
              description="Tickets with escalations or complaints appear here."
            />
          ) : (
            <div className="space-y-6">
              <StatGrid
                items={[
                  { label: "Total in queue", value: tickets.length },
                  {
                    label: "Escalated",
                    value: tickets.filter((t) => t.escalated).length,
                    tone: tickets.some((t) => t.escalated) ? "danger" : "default",
                  },
                  {
                    label: "Reassignable",
                    value: tickets.filter(canReassign).length,
                    tone: tickets.some(canReassign) ? "warning" : "default",
                  },
                  {
                    label: "Resolution overdue",
                    value: tickets.filter((t) => isOverdue(t.resolve_due_at, t.closed_at)).length,
                    tone: tickets.some((t) => isOverdue(t.resolve_due_at, t.closed_at))
                      ? "danger"
                      : "default",
                  },
                ]}
              />
              <div className="grid gap-6 lg:grid-cols-5">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-danger" aria-hidden="true" />
                    <CardTitle>Supervisor queue ({tickets.length})</CardTitle>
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
                        aria-pressed={active}
                        onClick={() => setSelectedId(t.id)}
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
                          <span className="font-mono text-xs">{t.id.slice(0, 8)}…{t.id.slice(-4)}</span>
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
                        {detailLoading ? (
                          <LoadingState label="Loading escalation details…" />
                        ) : detailError ? (
                          <ApiErrorBanner error={detailError} context="Detail unavailable" />
                        ) : detail ? (
                          <>
                            <ReportSummary report={detail.report} preview={preview} />
                            <div className="space-y-2 border-t border-border pt-4">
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

                    {catalog && detail && canReassign(selectedTicket) && (
                      <Card>
                        <CardHeader>
                          <CardTitle>Reassign escalated work</CardTitle>
                          <CardDescription>
                            Changing departments starts a new deadline cycle and requires a fresh acknowledgement.
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <ManualAssignForm
                            reassign
                            key={selectedTicket.id}
                            ticket={selectedTicket}
                            departments={catalog.departments}
                            preview={preview}
                            onAssigned={loadData}
                          />
                        </CardContent>
                      </Card>
                    )}
                  </>
                ) : null}
              </div>
            </div>
            </div>
          )}
        </div>
    </>
  );
}

export default function SupervisorPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading supervisor console…" />}>
      <Workspace role="supervisor" content={SupervisorContent} />
    </Suspense>
  );
}
