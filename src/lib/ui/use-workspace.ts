"use client";

import { useEffect, useRef, useState } from "react";
import {
  Id,
  type Catalog,
  type Identity,
  type Report,
  type Result,
  type Ticket,
  type TicketDetail,
} from "@/lib/contracts";
import { safeApi } from "@/lib/ui/api";

export type WorkspaceProps = { identity: Identity };
type Queue = {
  reports: Report[];
  tickets: Ticket[];
  catalog: Catalog | null;
  reportCursor?: string;
  ticketCursor?: string;
};

async function readPage<T extends { id: string }>(
  path: string, signal: AbortSignal, previous?: T[], cursor?: string,
): Promise<Result<T[]> & { nextCursor?: string }> {
  if (previous && !cursor) return { data: previous };
  const result = await safeApi<T[]>(path + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), {signal});
  if ("error" in result || !previous) return result;
  const seen = new Set(previous.map(row => row.id));
  return { ...result, data: [...previous, ...result.data.filter(row => !seen.has(row.id))] };
}

async function readQueue(role: Identity["role"], signal: AbortSignal, previous?: Queue): Promise<Result<Queue>> {
  const [tickets, reports, catalog] = await Promise.all([
    readPage<Ticket>("tickets",signal,previous?.tickets,previous?.ticketCursor),
    role === "citizen" || role === "verifier"
      ? readPage<Report>("reports",signal,previous?.reports,previous?.reportCursor)
      : Promise.resolve({ data: [] as Report[], nextCursor: undefined }),
    previous || role === "verifier" || role === "staff"
      ? Promise.resolve({ data: previous?.catalog ?? null })
      : safeApi<Catalog>("catalog",{signal}),
  ]);
  if ("error" in tickets) return tickets;
  if ("error" in reports) return reports;
  if ("error" in catalog) return catalog;
  return { data: {
    tickets:tickets.data, reports:reports.data, catalog:catalog.data,
    reportCursor:reports.nextCursor, ticketCursor:tickets.nextCursor,
  } };
}

export function useQueue({ identity }: WorkspaceProps) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<Result<Queue> | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef<AbortController | null>(null);
  const { role } = identity;

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    readQueue(role, controller.signal).then((result) => {
      if (!controller.signal.aborted) setResponse(result);
    }).catch(error => { if (!controller.signal.aborted) throw error; });
    return () => controller.abort();
  }, [role, identity.id, identity.department_id, revision]);

  function reload() {
    request.current?.abort();
    setLoadingMore(false);
    setResponse(null);
    setRevision((n) => n + 1);
  }

  async function loadMore() {
    const signal = request.current?.signal;
    if (loadingMore || !queue || !signal || signal.aborted) return;
    setLoadingMore(true);
    try {
      const result = await readQueue(role,signal,queue);
      if (!signal.aborted) setResponse(result);
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      if (!signal.aborted) setLoadingMore(false);
    }
  }

  const queue = response && "data" in response ? response.data : null;
  const tickets = queue?.tickets ?? [];
  return {
    tickets:
      role === "staff"
        ? tickets.filter(
            (t) =>
              identity.department_id &&
              t.department_id === identity.department_id
          )
        : tickets,
    reports: (queue?.reports ?? []).filter(
      (r) => role !== "citizen" || r.citizen_id === identity.id
    ),
    catalog: queue?.catalog ?? null,
    error: response && "error" in response ? response.error : null,
    loading: !response,
    hasMore: Boolean(queue?.ticketCursor || queue?.reportCursor),
    loadingMore, loadMore,
    reload,
    revision,
  };
}

/**
 * Binds detail responses to (id, revision, retry) so stale requests never
 * populate another ticket's evidence or review controls.
 */
export function useTicketDetail(
  id: string | null,
  { identity }: WorkspaceProps,
  revision = 0
) {
  const [retry, setRetry] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    result: Result<TicketDetail>;
  } | null>(null);
  const key = `${id}:${revision}:${retry}`;
  const valid = Id.safeParse(id).success;

  useEffect(() => {
    if (!valid || !id) return;
    let active = true;
    safeApi<TicketDetail>(`tickets/${id}`).then((result) => {
      if (active) setResponse({ key, result });
    });
    return () => {
      active = false;
    };
  }, [id, key, valid]);

  const result = response?.key === key ? response.result : null;
  const detail = result && "data" in result ? result.data : null;
  const mismatch =
    detail &&
    (detail.ticket.id !== id ||
      (identity.role === "citizen" &&
        detail.report.citizen_id !== identity.id) ||
      (identity.role === "staff" &&
        detail.ticket.department_id !== identity.department_id) ||
      (identity.role === "supervisor" &&
        !detail.ticket.escalated &&
        !detail.complaints.length) ||
      [
        detail.events,
        detail.proofs,
        detail.complaints,
        detail.escalations,
        detail.reopen_requests,
      ].some((rows) => rows.some((row) => row.ticket_id !== id)));

  const error =
    id && (!valid || mismatch)
      ? { code: "NOT_FOUND", message: "No matching ticket detail." }
      : result && "error" in result
        ? result.error
        : null;

  return {
    detail: error ? null : detail,
    error,
    loading: Boolean(id && !error && !detail),
    reload: () => setRetry((n) => n + 1),
  };
}
