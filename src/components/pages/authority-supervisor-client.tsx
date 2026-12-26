"use client";

import { matchesTicket, QueueHeader, QueueSearch, TicketQueue } from "./queue";
import React, { useMemo, useState } from "react";
import { AlertTriangle, MessageSquareWarning } from "lucide-react";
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
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";

function SupervisorContent(props: WorkspaceProps) {
  const queue = useQueue(props);
  const {
    tickets,
    catalog,
    revision,
    loading,
    error,
    reload,
  } = queue;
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
        .filter((t) => !query || matchesTicket(t, query)),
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
      <QueueHeader
        title="Supervisor console"
        description="Review overdue work, investigate complaints and reassign eligible tickets."
        queue={queue}
      />
      <QueueSearch
        label="Search ticket ID, category, priority, city or ward"
        placeholder="Search ID, category, priority, city or ward"
        value={search}
        onChange={setSearch}
      >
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
      </QueueSearch>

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
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(19rem,0.9fr)_minmax(0,2fr)]">
          <Card className="min-w-0 lg:sticky lg:top-20">
            <CardHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <CardTitle>Oversight queue ({filtered.length})</CardTitle>
              </div>
              <CardDescription>
                Escalation is independent of workflow status.
              </CardDescription>
            </CardHeader>
            <TicketQueue
              label="Visible tickets"
              tickets={filtered}
              selected={selectedId}
              onSelect={setChoice}
            />
          </Card>

          <div className="space-y-5 min-w-0">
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
                        onAssigned={queue.completed}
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
