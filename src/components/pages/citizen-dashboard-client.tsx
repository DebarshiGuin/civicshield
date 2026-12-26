"use client";

import { Select } from "@/components/ui/form-controls";
import { QueueHeader, QueueSearch } from "./queue";
import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  Plus,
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
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function CitizenDashboardContent(props: WorkspaceProps) {
  const queue = useQueue(props);
  const {
    reports: loadedReports,
    tickets: loadedTickets,
    catalog,
    loading,
    error,
    reload,
  } = queue;

  const [search, setSearch] = React.useState("");
  const [order, setOrder] = React.useState("latest");
  const query = search.trim().toLowerCase();
  const matches = (...fields: (string | undefined | null)[]) =>
    fields.join(" ").toLowerCase().includes(query);
  const reports = loadedReports.filter(r => matches(
    r.id, CATEGORY_LABELS[r.category], cityLabel(r.city), r.ward, r.status, r.description
  ));
  const tickets = loadedTickets.filter(t => matches(
    t.id, t.category && CATEGORY_LABELS[t.category], t.city && cityLabel(t.city),
    t.ward, t.status.replaceAll("_", " ")
  ));
  if (order === "oldest") {
    reports.reverse();
    tickets.reverse();
  }

  const deptName = (deptId: string | null) => {
    if (!deptId) return "Unassigned";
    return (
      catalog?.departments.find((d) => d.id === deptId)?.name ??
      deptId.slice(0, 8)
    );
  };

  return (
    <div className="space-y-6">
      <QueueHeader
        title="My reports"
        description="Follow your reports from the first review to the completed repair."
        queue={queue}
      >
        <Link
          href="/citizen/report"
          className={buttonVariants({ size: "sm", className: "lg:hidden" })}
        >
          <Plus className="size-4" aria-hidden="true" />
          Report a hazard
        </Link>
      </QueueHeader>

      <QueueSearch label="Search loaded reports and tickets" placeholder="Search by reference, category, city or status"
        value={search} onChange={setSearch}>
        <Select aria-label="Order loaded records" value={order} onChange={event => setOrder(event.target.value)}>
          <option value="latest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </Select>
      </QueueSearch>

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
        <div className="grid min-w-0 items-start gap-5 [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {tickets.length > 0 && (
            <a href="#my-tickets" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-primary lg:hidden">
              <TicketIcon className="size-4" aria-hidden="true" />
              Jump to tickets ({tickets.length})
            </a>
          )}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle>Submitted reports ({reports.length})</CardTitle>
              </div>
              <CardDescription>
                A verifier reviews each report before a ticket is opened.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {reports.length === 0 ? (
                <EmptyState
                  title={query ? "No matching loaded reports" : "No reports yet"}
                  description={query ? "Try another search or clear the field." : "Submit a hazard report with a photo and location to begin tracking."}
                />
              ) : (
                <div className="divide-y divide-border">
                  {reports.map((report) => (
                    <article
                      key={report.id}
                      className="flex flex-col gap-1.5 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-heading">
                          {CATEGORY_LABELS[report.category]}
                        </h3>
                        <ReportStatusBadge status={report.status} />
                      </div>
                      <p className="text-xs font-medium text-muted-foreground">
                        {cityLabel(report.city)} · {report.ward === "unmapped" ? "Ward unavailable" : "Ward " + report.ward}
                      </p>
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
                        <p className="mt-1 border-l-2 border-border-strong pl-3 text-xs leading-5 text-muted-foreground">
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

          <Card id="my-tickets" className="scroll-mt-20">
            <CardHeader>
              <div className="flex items-center gap-2">
                <TicketIcon
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>Tickets ({tickets.length})</CardTitle>
              </div>
              <CardDescription>
                Open a ticket to see the repair history or raise a concern.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {tickets.length === 0 ? (
                <EmptyState
                  title={query ? "No matching loaded tickets" : "No tickets yet"}
                  description={query ? "Try a different search or clear the field." : "Approved reports create tracked tickets here."}
                />
              ) : (
                <div className="divide-y divide-border">
                  {tickets.map((ticket) => (
                    <article
                      key={ticket.id}
                      className="flex flex-col items-start gap-3 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="w-full min-w-0 space-y-2">
                        <h3 className="text-sm font-semibold text-heading">{deptName(ticket.department_id)}</h3>
                        {ticket.category && ticket.city && <span className="block text-sm">{CATEGORY_LABELS[ticket.category]} · {cityLabel(ticket.city)} · {ticket.ward === "unmapped" ? "Ward unavailable" : "Ward " + ticket.ward}</span>}
                        <div className="flex flex-wrap items-center gap-2">
                          <TicketStatusBadge status={ticket.status} />
                          <EscalationBadge escalated={ticket.escalated} />
                          <PriorityBadge priority={ticket.priority} />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            Ticket: <CopyId id={ticket.id} label="ticket ID" />
                          </span>
                          {(ticket.closed_at || ticket.resolve_due_at) && (
                            <span>
                              {ticket.closed_at ? "Closed" : "Due"}{" "}
                              <TimestampText value={ticket.closed_at ?? ticket.resolve_due_at} />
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
