"use client";

import { QueueHeader, QueueSearch, TicketQueue } from "./queue";
import React, { useState } from "react";
import { Wrench } from "lucide-react";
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
  LoadingState,
} from "@/components/shared/status";
import { StaffTicketWorkbench, type RepairDraft } from "@/components/staff/ticket-workbench";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";

function StaffContent(props: WorkspaceProps) {
  const [choice, setChoice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | TicketStatus>("");

  // The account workspace, unlike a detail card, survives a queue refresh.
  // Evidence stays in memory only, scoped to the assignment that received it.
  const [drafts, setDrafts] = useState<Record<string, RepairDraft>>({});
  const [busy, setBusy] = useState(false);
  const hasDrafts = Object.keys(drafts).length > 0;

  React.useEffect(() => {
    if (!hasDrafts && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const leave = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || event.defaultPrevented ||
          event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Leave this queue? Unsubmitted drafts will be lost.")) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", leave, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", leave, true);
    };
  }, [busy, hasDrafts]);

  const queue = useQueue(props,{q:search.trim(),status:statusFilter});
  const {
    tickets,
    revision,
    loading,
    error,
    reload,
  } = queue;
  const filtered=tickets;
  const selected = filtered.find((t) => t.id === choice) ?? filtered[0];
  const selectedId = selected?.id ?? null;
  const {
    detail,
    loading: detailLoading,
    error: detailError,
  } = useTicketDetail(selectedId, props, revision);
  const selectedTicket = detail?.ticket ?? selected;

  const draftKey = [props.identity.id, props.identity.department_id, selectedId, selected?.assigned_at].join(":");
  function editDraft(patch: Partial<RepairDraft>) {
    setDrafts(previous => {
      const next = { ...previous };
      const draft = { ...previous[draftKey], ...patch };
      if (!draft.file && !draft.description && !draft.note) delete next[draftKey];
      else next[draftKey] = draft;
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <fieldset className="min-w-0 space-y-5" disabled={busy}>
      <legend className="sr-only">Department queue controls</legend>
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
      </fieldset>
      {hasDrafts && <p className="text-sm text-muted-foreground">
        Drafts stay with their tickets until you leave this workspace.
      </p>}

      {error && (
        <ApiErrorBanner
          error={error}
          context="Failed to load department tickets"
          onRetry={reload}
        />
      )}

      {error ? null : loading ? (
        <LoadingState label="Loading department queue…" />
      ) : !search.trim() && !statusFilter && tickets.length === 0 ? (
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
                Escalated work first, then the nearest deadline.
              </CardDescription>
            </CardHeader>
            <TicketQueue
              disabled={busy}
              label="Visible tickets"
              tickets={filtered}
              selected={selectedId}
              onSelect={setChoice}
            />
          </Card>

          <div className="min-w-0">
            {selectedTicket ? (
              <StaffTicketWorkbench
                key={draftKey}
                draft={drafts[draftKey]}
                editDraft={editDraft}
                setBusy={setBusy}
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
