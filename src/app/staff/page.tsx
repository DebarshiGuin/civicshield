"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RefreshCw, Wrench } from "lucide-react";
import type { Ticket, TicketDetail } from "@/lib/contracts";
import { isPreviewParam } from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import { useSession } from "@/lib/ui/use-session";
import { getPreviewDetail, uiIdentities, uiTickets } from "@/fixtures/ui";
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
import { StaffTicketWorkbench } from "@/components/staff/ticket-workbench";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function StaffContent() {
  const searchParams = useSearchParams();
  const preview = isPreviewParam(searchParams.get("preview"));
  const { identity, loading: sessionLoading, error: sessionError, refresh: refreshSession, logout } =
    useSession({ preview, previewRole: "staff" });

  const initialPreviewTickets = preview
    ? uiTickets.filter((t) => t.department_id === uiIdentities.staff.department_id)
    : [];
  const [tickets, setTickets] = useState<Ticket[]>(initialPreviewTickets);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(
    initialPreviewTickets[0]?.id ?? null
  );
  const [detail, setDetail] = useState<TicketDetail | null>(
    preview && initialPreviewTickets[0]
      ? getPreviewDetail(initialPreviewTickets[0].id)
      : null
  );
  const [detailError, setDetailError] = useState<{ code: string; message: string } | null>(null);

  const loadTickets = useCallback(async () => {
    if (preview) {
      const deptId = uiIdentities.staff.department_id;
      const scoped = uiTickets.filter((t) => t.department_id === deptId);
      setTickets(scoped);
      setSelectedId((prev) => prev ?? scoped[0]?.id ?? null);
      setError(null);
      setLoading(false);
      return;
    }
    if (!identity) return;
    setLoading(true);
    setError(null);
    const res = await safeApi<Ticket[]>("tickets");
    if ("data" in res) {
      setTickets(res.data);
      setSelectedId((prev) => prev ?? res.data[0]?.id ?? null);
    } else {
      setError(res.error);
    }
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
      const res = await safeApi<Ticket[]>("tickets");
      if (!active) return;
      if ("data" in res) {
        setTickets(res.data);
        setSelectedId((prev) => prev ?? res.data[0]?.id ?? null);
        setError(null);
      } else {
        setError(res.error);
      }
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
        requiredRole="staff"
        preview={preview}
        onRetry={refreshSession}
      >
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
            <Button variant="outline" size="sm" onClick={loadTickets} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh tickets
            </Button>
          </div>

          {error && (
            <ApiErrorBanner error={error} context="Failed to load department tickets" onRetry={loadTickets} />
          )}

          {effectiveLoading ? (
            <LoadingState label="Loading department ticket queue…" />
          ) : tickets.length === 0 ? (
            <EmptyState
              title="No assigned tickets for your department"
              description="Once a verifier approves and routes a hazard report to your department, it will appear here."
            />
          ) : (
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
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <CopyId id={t.id} label="ticket ID" />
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
                    detailError={detailError}
                    preview={preview}
                    onUpdated={() => {
                      void loadTickets();
                      void loadDetail(selectedTicket.id);
                    }}
                  />
                ) : (
                  <EmptyState
                    title="Select a ticket"
                    description="Choose a ticket from your department queue to view actions."
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </RoleGate>
    </AppShell>
  );
}

export default function StaffPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading department dashboard…" />}>
      <StaffContent />
    </Suspense>
  );
}
