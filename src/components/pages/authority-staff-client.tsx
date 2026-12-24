"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw, Wrench } from "lucide-react";
import type { TicketStatus } from "@/lib/contracts";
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
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { StaffTicketWorkbench } from "@/components/staff/ticket-workbench";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-controls";

function StaffContent(props: WorkspaceProps) {
  const {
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
  const [statusFilter, setStatusFilter] = useState<"" | TicketStatus>("");

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      tickets
        .filter((t) => !statusFilter || t.status === statusFilter)
        .filter((t) => !query || t.id.toLowerCase().includes(query)),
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-heading sm:text-2xl">
            Department queue
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Work tickets assigned to your department and submit repair proof for
            independent verification.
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
      </div>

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
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle>Assigned queue ({filtered.length})</CardTitle>
              </div>
              <CardDescription>
                Select a ticket to update work or submit proof.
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
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-mono">
                        {t.id.slice(0, 8)}…{t.id.slice(-4)}
                      </span>
                      <TimestampText value={t.resolve_due_at} />
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <div className="lg:col-span-3">
            {selectedTicket ? (
              <StaffTicketWorkbench
                key={selectedTicket.id}
                ticket={selectedTicket}
                detail={detail}
                detailLoading={detailLoading}
                detailError={detailError}
                onUpdated={reload}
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
