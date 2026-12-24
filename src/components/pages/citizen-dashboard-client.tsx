"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  Plus,
  RefreshCw,
  Ticket as TicketIcon,
} from "lucide-react";
import { CATEGORY_LABELS, cityLabel } from "@/lib/ui/format";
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
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function CitizenDashboardContent(props: WorkspaceProps) {
  const {
    reports,
    tickets,
    catalog,
    loading,
    error,
    reload,
    hasMore,
    loadingMore,
    loadMore,
  } = useQueue(props);

  const deptName = (deptId: string | null) => {
    if (!deptId) return "Unassigned";
    return (
      catalog?.departments.find((d) => d.id === deptId)?.name ??
      deptId.slice(0, 8)
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-heading sm:text-2xl">
            My reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your submitted hazard reports and follow verification through
            resolution.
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
          <Link
            href="/citizen/report"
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
          context="Failed to load your records"
          onRetry={reload}
        />
      )}

      {error ? null : loading ? (
        <LoadingState label="Loading your reports and tickets…" />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle>Submitted reports ({reports.length})</CardTitle>
              </div>
              <CardDescription>
                Rejected reports do not create tickets.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {reports.length === 0 ? (
                <EmptyState
                  title="No reports yet"
                  description="Submit a hazard report with a photo and location to begin tracking."
                  action={
                    <Link
                      href="/citizen/report"
                      className={buttonVariants({ size: "sm" })}
                    >
                      Report a hazard
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-border">
                  {reports.map((report) => (
                    <article
                      key={report.id}
                      className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <ReportStatusBadge status={report.status} />
                        <span className="text-sm font-semibold text-foreground">
                          {CATEGORY_LABELS[report.category]}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {cityLabel(report.city)} · ward {report.ward}
                        </span>
                      </div>
                      <p className="break-words text-sm text-foreground/90">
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
                    </article>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <TicketIcon
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>Tickets ({tickets.length})</CardTitle>
              </div>
              <CardDescription>
                Escalation status is tracked separately from work progress.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {tickets.length === 0 ? (
                <EmptyState
                  title="No tickets yet"
                  description="Approved reports create tracked tickets here."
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
                          <span>
                            Department: {deptName(ticket.department_id)}
                          </span>
                          {ticket.resolve_due_at && (
                            <span>
                              Due:{" "}
                              <TimestampText value={ticket.resolve_due_at} />
                            </span>
                          )}
                        </div>
                      </div>
                      <Link
                        href={`/citizen/tickets/${ticket.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        View details
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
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
  );
}

export function CitizenDashboardClient() {
  return <Workspace role="citizen" content={CitizenDashboardContent} />;
}
