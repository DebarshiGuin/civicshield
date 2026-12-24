"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, MessageSquareWarning, RefreshCw } from "lucide-react";
import { isOverdue } from "@/lib/ui/format";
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
  TimestampText,
} from "@/components/shared/status";
import {
  ReportSummary,
  TicketTimeline,
} from "@/components/shared/ticket-timeline";
import {
  canReassign,
  ManualAssignForm,
} from "@/components/management/assign-form";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

function SupervisorContent(props: WorkspaceProps) {
  const {
    tickets,
    catalog,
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
  const [viewFilter, setViewFilter] = useState<
    "all" | "escalated" | "reassignable" | "overdue"
  >("all");

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      tickets
        .filter((t) =>
          viewFilter === "escalated"
            ? t.escalated
            : viewFilter === "reassignable"
              ? canReassign(t)
              : viewFilter === "overdue"
                ? isOverdue(t.resolve_due_at, t.closed_at)
                : true
        )
        .filter((t) => !query || t.id.toLowerCase().includes(query)),
    [tickets, viewFilter, query]
  );

  const selected = filtered.find((t) => t.id === choice) ?? filtered[0];
  const selectedId = selected?.id ?? null;
  const {
    detail,
    loading: detailLoading,
    error: detailError,
  } = useTicketDetail(selectedId, props, revision);
  const selectedTicket = detail?.ticket ?? selected;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-heading sm:text-2xl">
            Supervisor console
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor deadline escalations and citizen complaints. Reassign only
            escalated active tickets.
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
          aria-label="Search ticket ID"
          placeholder="Search ticket ID…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:col-span-2"
        />
        <Select
          aria-label="Filter queue"
          value={viewFilter}
          onChange={(e) =>
            setViewFilter(
              e.target.value as "all" | "escalated" | "reassignable" | "overdue"
            )
          }
        >
          <option value="all">All visible cases</option>
          <option value="escalated">Escalated only</option>
          <option value="reassignable">Reassignable only</option>
          <option value="overdue">Resolution overdue</option>
        </Select>
      </div>

      {error && (
        <ApiErrorBanner
          error={error}
          context="Failed to load supervisor queue"
          onRetry={reload}
        />
      )}

      {error ? null : loading ? (
        <LoadingState label="Loading supervisor queue…" />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No escalations or complaints"
          description="Tickets with missed deadlines or citizen complaints appear here."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching tickets"
          description="Try clearing the search or filter."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="h-4 w-4 text-danger"
                  aria-hidden="true"
                />
                <CardTitle>Oversight queue ({filtered.length})</CardTitle>
              </div>
              <CardDescription>
                Escalation is independent of workflow status.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {filtered.map((t) => {
                const active = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setChoice(t.id)}
                    className={`w-full cursor-pointer rounded-md border p-3 text-left transition-colors ${
                      active
                        ? "border-primary bg-selected-bg"
                        : "border-border bg-surface hover:bg-surface-muted"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TicketStatusBadge status={t.status} />
                      <EscalationBadge escalated={t.escalated} />
                      <PriorityBadge priority={t.priority} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono">
                        {t.id.slice(0, 8)}…{t.id.slice(-4)}
                      </span>
                      {isOverdue(t.resolve_due_at, t.closed_at) && (
                        <Badge variant="danger">Overdue</Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <div className="space-y-5 lg:col-span-3">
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
                      Ticket{" "}
                      <CopyId id={selectedTicket.id} label="ticket ID" />
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    {detailLoading ? (
                      <LoadingState label="Loading escalation details…" />
                    ) : detailError ? (
                      <ApiErrorBanner
                        error={detailError}
                        context="Detail unavailable"
                      />
                    ) : detail ? (
                      <>
                        <ReportSummary report={detail.report} />

                        <div className="space-y-2 border-t border-border pt-4">
                          <h3 className="text-sm font-semibold text-foreground">
                            Deadline escalations ({detail.escalations.length})
                          </h3>
                          {detail.escalations.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              No deadline escalations recorded.
                            </p>
                          ) : (
                            detail.escalations.map((esc) => (
                              <div
                                key={esc.id}
                                className="space-y-1 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant="danger">
                                    {esc.deadline_kind.toUpperCase()} · cycle{" "}
                                    {esc.cycle}
                                  </Badge>
                                  <Badge
                                    variant={
                                      esc.source === "manual"
                                        ? "warning"
                                        : "info"
                                    }
                                  >
                                    source: {esc.source}
                                  </Badge>
                                </div>
                                <p className="text-muted-foreground">
                                  Due: <TimestampText value={esc.due_at} /> ·
                                  Logged:{" "}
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
                              No complaints filed on this ticket.
                            </p>
                          ) : (
                            detail.complaints.map((c) => (
                              <div
                                key={c.id}
                                className="space-y-1 rounded-md border border-border bg-surface-muted p-3 text-xs"
                              >
                                <p className="break-words text-sm text-foreground">
                                  {c.reason}
                                </p>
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
                    ) : null}
                  </CardContent>
                </Card>

                {catalog && detail && canReassign(selectedTicket) && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Reassign escalated work</CardTitle>
                      <CardDescription>
                        Transfers start a new deadline cycle requiring fresh
                        acknowledgement.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ManualAssignForm
                        reassign
                        key={selectedTicket.id}
                        ticket={selectedTicket}
                        departments={catalog.departments}
                        onAssigned={reload}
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
  );
}

export function AuthoritySupervisorClient() {
  return <AuthorityWorkspace role="supervisor" content={SupervisorContent} />;
}
