"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus, RefreshCw, ArrowRight, FileText, Ticket as TicketIcon } from "lucide-react";
import type { Catalog, Report, Ticket } from "@/lib/contracts";
import {
  CATEGORY_LABELS,
  isPreviewParam,
  withPreview,
} from "@/lib/ui/format";
import { safeApi } from "@/lib/ui/api";
import { useSession } from "@/lib/ui/use-session";
import { uiCatalog, uiReports, uiTickets } from "@/fixtures/ui";
import { AppShell, RoleGate } from "@/components/shared/shell";
import {
  ApiErrorBanner,
  CopyId,
  EmptyState,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  ReportStatusBadge,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function CitizenDashboardContent() {
  const searchParams = useSearchParams();
  const preview = isPreviewParam(searchParams.get("preview"));
  const { identity, loading: sessionLoading, error: sessionError, refresh: refreshSession, logout } =
    useSession({ preview, previewRole: "citizen" });

  const [reports, setReports] = useState<Report[]>(preview ? uiReports : []);
  const [tickets, setTickets] = useState<Ticket[]>(preview ? uiTickets : []);
  const [catalog, setCatalog] = useState<Catalog | null>(preview ? uiCatalog : null);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const loadData = useCallback(async () => {
    if (preview) return;
    if (!identity) return;
    setLoading(true);
    setError(null);
    const [rRes, tRes, cRes] = await Promise.all([
      safeApi<Report[]>("reports"),
      safeApi<Ticket[]>("tickets"),
      safeApi<Catalog>("catalog"),
    ]);
    if ("error" in rRes) {
      setError(rRes.error);
    } else if ("error" in tRes) {
      setError(tRes.error);
    } else {
      setReports(rRes.data);
      setTickets(tRes.data);
      if ("data" in cRes) setCatalog(cRes.data);
    }
    setLoading(false);
  }, [identity, preview]);

  useEffect(() => {
    if (preview || sessionLoading || !identity) return;
    let active = true;
    (async () => {
      const [rRes, tRes, cRes] = await Promise.all([
        safeApi<Report[]>("reports"),
        safeApi<Ticket[]>("tickets"),
        safeApi<Catalog>("catalog"),
      ]);
      if (!active) return;
      if ("error" in rRes) {
        setError(rRes.error);
      } else if ("error" in tRes) {
        setError(tRes.error);
      } else {
        setReports(rRes.data);
        setTickets(tRes.data);
        if ("data" in cRes) setCatalog(cRes.data);
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [preview, sessionLoading, identity]);

  const effectiveLoading = !preview && !sessionLoading && !identity ? false : loading;

  const deptName = (deptId: string | null) => {
    if (!deptId) return "Unassigned";
    return catalog?.departments.find((d) => d.id === deptId)?.name ?? deptId.slice(0, 8);
  };

  return (
    <AppShell identity={identity} preview={preview} onLogout={logout}>
      <RoleGate
        identity={identity}
        loading={sessionLoading}
        error={sessionError}
        requiredRole="citizen"
        preview={preview}
        onRetry={refreshSession}
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Citizen dashboard
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Track only your own submitted hazard reports and resulting work
                tickets.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </Button>
              <Link
                href={withPreview("/citizen/report", preview)}
                className={buttonVariants({ size: "sm" })}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Report a hazard
              </Link>
            </div>
          </div>

          {error && (
            <ApiErrorBanner
              error={error}
              context="Failed to load citizen records"
              onRetry={loadData}
            />
          )}

          {effectiveLoading ? (
            <LoadingState label="Loading your reports and tickets…" />
          ) : (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle>My submitted reports ({reports.length})</CardTitle>
                  </div>
                  <CardDescription>
                    Report UUID is your permanent reference. Rejected reports do
                    not create a ticket.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {reports.length === 0 ? (
                    <EmptyState
                      title="No reports submitted yet"
                      description="Submit a synthetic hazard report with a photo and GPS or manual pin to start the verification workflow."
                      action={
                        <Link
                          href={withPreview("/citizen/report", preview)}
                          className={buttonVariants({ size: "sm" })}
                        >
                          Submit first report
                        </Link>
                      }
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {reports.map((report) => (
                        <article
                          key={report.id}
                          className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <ReportStatusBadge status={report.status} />
                              <span className="text-sm font-semibold text-foreground">
                                {CATEGORY_LABELS[report.category]}
                              </span>
                              <span className="text-xs text-muted-foreground capitalize">
                                {report.city} · ward {report.ward}
                              </span>
                            </div>
                            <p className="text-sm text-foreground/90 break-words">
                              {report.description}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                Ref: <CopyId id={report.id} label="report ID" />
                              </span>
                              <span>
                                {report.source === "gps"
                                  ? `GPS (±${report.accuracy_m ?? "?"} m)`
                                  : "Manual pin"}
                              </span>
                              <TimestampText value={report.created_at} />
                            </div>
                            {report.review_reason && (
                              <p className="text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  Review note:
                                </span>{" "}
                                {report.review_reason}
                              </p>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <TicketIcon className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle>Related tickets ({tickets.length})</CardTitle>
                  </div>
                  <CardDescription>
                    Escalation status is tracked independently of workflow status.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {tickets.length === 0 ? (
                    <EmptyState
                      title="No tickets yet"
                      description="Once a verifier approves your report, a tracked ticket appears here."
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {tickets.map((ticket) => (
                        <article
                          key={ticket.id}
                          className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <TicketStatusBadge status={ticket.status} />
                              <EscalationBadge escalated={ticket.escalated} />
                              <PriorityBadge priority={ticket.priority} />
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                Ticket: <CopyId id={ticket.id} label="ticket ID" />
                              </span>
                              <span>Department: {deptName(ticket.department_id)}</span>
                              {ticket.resolve_due_at && (
                                <span>
                                  Due: <TimestampText value={ticket.resolve_due_at} />
                                </span>
                              )}
                            </div>
                          </div>
                          <Link
                            href={withPreview(`/citizen/tickets/${ticket.id}`, preview)}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            View timeline
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </article>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </RoleGate>
    </AppShell>
  );
}

export default function CitizenPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading citizen workspace…" />}>
      <CitizenDashboardContent />
    </Suspense>
  );
}
