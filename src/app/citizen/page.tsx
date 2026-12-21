"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { Plus, RefreshCw, ArrowRight, FileText, Ticket as TicketIcon } from "lucide-react";
import {
  CATEGORY_LABELS,
  withPreview,
} from "@/lib/ui/format";
import { Workspace } from "@/components/shared/shell";
import { type WorkspaceProps, useQueue } from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  CopyId,
  EmptyState,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  ReportStatusBadge,
  StatGrid,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function CitizenDashboardContent(props: WorkspaceProps) {
  const { preview } = props;
  const { reports, tickets, catalog, loading, error, reload: loadData } = useQueue(props);


  const deptName = (deptId: string | null) => {
    if (!deptId) return "Unassigned";
    return catalog?.departments.find((d) => d.id === deptId)?.name ?? deptId.slice(0, 8);
  };

  return (
    <>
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

          {error ? null : loading ? (
            <LoadingState label="Loading your reports and tickets…" />
          ) : (
            <div className="space-y-6">
              <StatGrid
                items={[
                  { label: "Submitted reports", value: reports.length },
                  {
                    label: "Pending review",
                    value: reports.filter((r) => r.status === "pending").length,
                    tone: reports.some((r) => r.status === "pending") ? "warning" : "default",
                  },
                  {
                    label: "Open tickets",
                    value: tickets.filter((t) => t.status !== "closed").length,
                  },
                  {
                    label: "Closed tickets",
                    value: tickets.filter((t) => t.status === "closed").length,
                    tone: tickets.some((t) => t.status === "closed") ? "success" : "default",
                  },
                ]}
              />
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
    </>
  );
}

export default function CitizenPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading citizen workspace…" />}>
      <Workspace role="citizen" content={CitizenDashboardContent} />
    </Suspense>
  );
}
