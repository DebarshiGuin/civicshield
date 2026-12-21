"use client";

import React, { Suspense, useState } from "react";
import { RefreshCw, Wrench } from "lucide-react";
import { Workspace } from "@/components/shared/shell";
import { type WorkspaceProps, useQueue, useTicketDetail } from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  EmptyState,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  StatGrid,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { StaffTicketWorkbench } from "@/components/staff/ticket-workbench";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function StaffContent(props: WorkspaceProps) {
  const { preview } = props;
  const { tickets, revision, loading, error, reload: loadData } = useQueue(props);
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
                Department staff dashboard
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Showing tickets assigned exclusively to your department (enforced
                server-side).
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh tickets
            </Button>
          </div>

          {error && (
            <ApiErrorBanner error={error} context="Failed to load department tickets" onRetry={loadData} />
          )}

          {error ? null : loading ? (
            <LoadingState label="Loading department ticket queue…" />
          ) : tickets.length === 0 ? (
            <EmptyState
              title="No assigned tickets for your department"
              description="Once a verifier approves and routes a hazard report to your department, it will appear here."
            />
          ) : (
            <div className="space-y-6">
              <StatGrid
                items={[
                  { label: "Assigned", value: tickets.filter((t) => t.status === "assigned").length },
                  { label: "In progress", value: tickets.filter((t) => t.status === "in_progress").length },
                  {
                    label: "Proof pending",
                    value: tickets.filter((t) => t.status === "proof_pending").length,
                    tone: tickets.some((t) => t.status === "proof_pending") ? "warning" : "default",
                  },
                  {
                    label: "Escalated",
                    value: tickets.filter((t) => t.escalated).length,
                    tone: tickets.some((t) => t.escalated) ? "danger" : "default",
                  },
                ]}
              />
              <div className="grid gap-6 lg:grid-cols-5">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle>Assigned queue ({tickets.length})</CardTitle>
                  </div>
                  <CardDescription>Select a ticket to update work or upload repair proof.</CardDescription>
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
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="font-mono text-xs">{t.id.slice(0, 8)}…{t.id.slice(-4)}</span>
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
                    preview={preview}
                    onUpdated={loadData}
                  />
                ) : (
                  <EmptyState
                    title="Select a ticket"
                    description="Choose a ticket from your department queue to view actions."
                  />
                )}
              </div>
            </div>
            </div>
          )}
        </div>
    </>
  );
}

export default function StaffPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading department dashboard…" />}>
      <Workspace role="staff" content={StaffContent} />
    </Suspense>
  );
}
