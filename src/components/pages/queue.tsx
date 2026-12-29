import type { ReactNode } from "react";
import { ChevronRight, RefreshCw, Search } from "lucide-react";
import type { Ticket } from "@/lib/contracts";
import { isOverdue, cityLabel, CATEGORY_LABELS } from "@/lib/ui/format";
import type { useQueue } from "@/lib/ui/use-workspace";
import {
  EscalationBadge,
  PriorityBadge,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";

type QueueActions = Pick<
  ReturnType<typeof useQueue>,
  "loading" | "reload" | "loadingMore" | "loadMore" | "hasMore" | "notice" | "moreError"
>;

export function QueueHeader({
  title,
  description,
  queue,
  refreshLabel = "Refresh",
  children,
}: {
  title: string;
  description: string;
  queue: QueueActions;
  refreshLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="text-2xl font-semibold tracking-tight text-heading sm:text-[1.75rem] sm:leading-9">
          {title}
        </h1>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>
        {queue.hasMore && <p className="text-sm">Counts show loaded matches. More results are available.</p>}
        {queue.moreError && <p className="text-sm text-danger" role="alert">
          Could not load more records. {queue.moreError.message}
        </p>}
        {queue.notice && <p role="status">{queue.notice}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {queue.hasMore && (
          <Button
            variant="outline"
            size="sm"
            disabled={queue.loadingMore}
            onClick={queue.loadMore}
          >
            {queue.loadingMore ? "Loading…" : queue.moreError ? "Retry loading more" : "Load more"}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={queue.reload}
          disabled={queue.loading}
        >
          <RefreshCw
            className={cn("size-4", queue.loading && "motion-safe:animate-spin")}
            aria-hidden="true"
          />
          {refreshLabel}
        </Button>
        {children}
      </div>
    </div>
  );
}

export function QueueSearch({
  label,
  placeholder,
  value,
  onChange,
  children,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_15rem] sm:gap-3">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-10"
          type="search" maxLength={100}
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {children}
    </div>
  );
}

export function TicketQueue({
  tickets,
  selected,
  onSelect,
  disabled = false,
  label,
}: {
  tickets: Ticket[];
  selected: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <ul
      aria-label={label}
      className="max-h-[42dvh] divide-y divide-border overflow-y-auto overscroll-contain lg:max-h-[55dvh]"
    >
      {tickets.map((ticket) => {
        const active = selected === ticket.id;
        const awaitingAck = ticket.status === "assigned" && ticket.ack_due_at;
        const deadline = awaitingAck || ticket.resolve_due_at;
        const overdue = isOverdue(deadline, ticket.closed_at);
        return (
          <li key={ticket.id}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onSelect(ticket.id)}
              className={cn(
                "block w-full cursor-pointer space-y-2 border-l-[3px] px-4 py-4 text-left transition-colors focus-visible:-outline-offset-2 sm:px-5",
                active
                  ? "border-primary bg-selected-bg"
                  : "border-transparent hover:bg-surface-muted",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className="font-mono text-xs text-muted-foreground">
                  {ticket.id.slice(0, 8)}…{ticket.id.slice(-4)}
                </span>
                <ChevronRight className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                <TicketStatusBadge status={ticket.status} />
                <PriorityBadge priority={ticket.priority} />
                <EscalationBadge escalated={ticket.escalated} />
              </span>
              {ticket.category && ticket.city && <span className="block text-sm font-semibold text-heading">{CATEGORY_LABELS[ticket.category]} · {cityLabel(ticket.city)} · {ticket.ward === "unmapped" ? "Ward unavailable" : "Ward " + ticket.ward}</span>}
              {deadline && (
                <span className={cn("block text-xs", overdue ? "text-danger" : "text-muted-foreground")}>
                  {overdue ? (ticket.closed_at ? "Closed late" : "Overdue") : awaitingAck ? "Acknowledge by" : ticket.closed_at ? "Resolution deadline" : "Due"} ·{" "}
                  <TimestampText value={deadline} />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
