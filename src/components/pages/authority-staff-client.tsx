"use client";

import { matchesTicket, QueueHeader, QueueSearch, TicketQueue } from "./queue";
import React, { useMemo, useState } from "react";
import { Wrench } from "lucide-react";
import type { Ticket, TicketStatus } from "@/lib/contracts";
import { STATUS_LABELS } from "@/lib/ui/format";
import { AuthorityWorkspace } from "@/components/authority/authority-shell";
import {
  type WorkspaceProps,
  useQueue,
  useTicketDetail,
} from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  EmptyState,
  LoadingState,
} from "@/components/shared/status";
import { StaffTicketWorkbench } from "@/components/staff/ticket-workbench";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";

function nextDeadline(ticket: Ticket) {
  const due = ticket.status === "assigned" ? ticket.ack_due_at : ticket.resolve_due_at;
  return due ? Date.parse(due) : Infinity;
}

function StaffContent(props: WorkspaceProps) {
  const queue = useQueue(props);
  const {
    tickets,
    revision,
    loading,
    error,
    reload,
  } = queue;
  const [choice, setChoice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | TicketStatus>("");

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      tickets
        .filter((t) => !statusFilter || t.status === statusFilter)
        .filter((t) => !query || matchesTicket(t, query))
        .sort((a, b) => Number(Boolean(a.closed_at)) - Number(Boolean(b.closed_at))
          || Number(b.escalated) - Number(a.escalated)
          || nextDeadline(a) - nextDeadline(b)),
    [tickets, statusFilter, query]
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
        title="Department queue"
        description="Track assigned work and send completed repairs for independent review."
        queue={queue}
      />
      <QueueSearch
        label="Search ticket ID, category, priority, city or ward"
        placeholder="Search ID, category, priority, city or ward"
        value={search}
        onChange={setSearch}
      >
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "" | TicketStatus)}
        >
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS)
            .filter(([k]) => k !== "unassigned")
            .map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
        </Select>
      </QueueSearch>

      {error && (
        <ApiErrorBanner
          error={error}
          context="Failed to load department tickets"
          onRetry={reload}
        />
      )}

      {error ? null : loading ? (
        <LoadingState label="Loading department queue…" />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No assigned tickets"
          description="Approved reports routed to your department will appear here."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching tickets"
          description="Try clearing the search or status filter."
        />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(19rem,0.9fr)_minmax(0,2fr)]">
          <Card className="min-w-0 lg:sticky lg:top-20">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle>Assigned queue ({filtered.length})</CardTitle>
              </div>
              <CardDescription>
                Escalated work first, then the nearest deadline on loaded pages.
              </CardDescription>
            </CardHeader>
            <TicketQueue
              label="Visible tickets"
              tickets={filtered}
              selected={selectedId}
              onSelect={setChoice}
            />
          </Card>

          <div className="min-w-0">
            {selectedTicket ? (
              <StaffTicketWorkbench
                key={selectedTicket.id}
                ticket={selectedTicket}
                detail={detail}
                detailLoading={detailLoading}
                detailError={detailError}
                onUpdated={queue.completed}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export function AuthorityStaffClient() {
  return <AuthorityWorkspace role="staff" content={StaffContent} />;
}
