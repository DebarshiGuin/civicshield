"use client";

import { Input, Select } from "@/components/ui/form-controls";
import { QueueHeader, QueueSearch } from "./queue";
import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  Plus,
  Ticket as TicketIcon,
} from "lucide-react";
import { STATUS_LABELS, CATEGORY_LABELS, cityLabel } from "@/lib/ui/format";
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
import { safeApi } from "@/lib/ui/api";
import type { Catalog, Result } from "@/lib/contracts";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function CitizenDashboardContent(props: WorkspaceProps) {
  const [search, setSearch] = React.useState("");
  const [order, setOrder] = React.useState("latest");
  const [category,setCategory]=React.useState("");
  const [stage,setStage]=React.useState("");
  const [day,setDay]=React.useState("");
  const queue = useQueue(props,{q:search.trim(),sort:order,category,stage,day});
  const {
    reports,
    tickets,
    loading,
    error,
    reload,
  } = queue;

  // Department names are optional. A slow catalog must not delay scoped results
  // or run on every search keystroke. Auth errors still expire the session.
  const [retryCatalog, setRetryCatalog] = React.useState(0);
  const [lookup, setLookup] = React.useState<{key:string; response:Result<Catalog>} | null>(null);
  const lookupKey = [props.identity.id,queue.revision,retryCatalog].join(":");
  React.useEffect(() => {
    const controller = new AbortController();
    safeApi<Catalog>("catalog", {signal:controller.signal}).then(response => {
      if (!controller.signal.aborted) setLookup({key:lookupKey,response});
    }).catch(error => { if (!controller.signal.aborted) throw error; });
    return () => controller.abort();
  }, [lookupKey]);
  const result = lookup?.key === lookupKey ? lookup.response : null;
  const catalog = result && "data" in result ? result.data : null;

  const query=search.trim()||day||category||stage;
  const deptName = (deptId: string | null) => {
    if (!deptId) return "Unassigned";
    return (
      catalog?.departments.find((d) => d.id === deptId)?.name ??
      (result ? "Department unavailable" : "Checking department…")
    );
  };

  return (
    <div className="space-y-4">
      <QueueHeader
        title="My reports"
        description="Follow your reports from the first review to the completed repair."
        queue={queue}
      >
        {(query || reports.length > 0 || error) && <Link
          href="/citizen/report"
          className={buttonVariants({ size: "sm", className: "lg:hidden" })}
        >
          <Plus className="size-4" aria-hidden="true" />
          Report a hazard
        </Link>}
      </QueueHeader>

      <QueueSearch label="Search reports and tickets" placeholder="Reference, category or description"
        value={search} onChange={setSearch}>
        <Select aria-label="Order records" value={order} onChange={event => setOrder(event.target.value)}>
          <option value="latest">Newest first</option>
          <option value="updated">Latest activity</option>
          <option value="status">By status</option>
          <option value="oldest">Oldest first</option>
        </Select>
      </QueueSearch>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_minmax(15rem,1fr)]">
        <Select aria-label="Filter category" value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="">All categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </Select>
        <Select aria-label="Filter status" value={stage} onChange={e=>setStage(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries({pending:"Pending",rejected:"Rejected",approved:"Approved",...STATUS_LABELS}).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </Select>
        <label className="flex min-w-0 items-center gap-2 text-sm whitespace-nowrap">Submitted<Input className="flex-1" type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>
      </div>

      {result && "error" in result && !error && (
        <div className="flex flex-wrap items-center gap-3 text-sm" role="status">
          Department names are temporarily unavailable.
          <Button size="sm" variant="outline" onClick={() => setRetryCatalog(n => n+1)}>Retry department lookup</Button>
        </div>
      )}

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
                  action={!query && <Link href="/citizen/report" className={buttonVariants()}>
                    <Plus className="size-4" aria-hidden />Report a hazard
                  </Link>}
                  title={query ? "No matching reports" : "No reports yet"}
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
                          {CATEGORY_LABELS[report.approved_category ?? report.category]}
                        </h3>
                        <ReportStatusBadge status={report.status} />
                      </div>
                      {report.approved_category && report.approved_category !== report.category && (
                        <p className="text-sm text-muted-foreground">
                          Submitted as {CATEGORY_LABELS[report.category]} · corrected by verifier
                        </p>
                      )}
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
                      <div className="flex flex-wrap gap-4 text-sm text-primary">
                        {report.ticket_id && <Link className="underline" href={"/citizen/tickets/"+report.ticket_id}>Track ticket {report.ticket_id.slice(0,8)}</Link>}
                        {report.public_id && <Link className="underline" href={"/hazards/"+report.public_id}>Public record</Link>}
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

          {(query || reports.length > 0 || tickets.length > 0) && <Card id="my-tickets" className="scroll-mt-20">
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
                  title={query ? "No matching tickets" : "No tickets yet"}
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
          </Card>}
        </div>
      )}
    </div>
  );
}

export function CitizenDashboardClient() {
  return <Workspace role="citizen" content={CitizenDashboardContent} />;
}
