"use client";

import { useEffect, useState } from "react";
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
type Queue = { reports: Report[]; tickets: Ticket[]; catalog: Catalog | null };

async function readQueue(role: Identity["role"]): Promise<Result<Queue>> {
  const [tickets, reports, catalog] = await Promise.all([
    safeApi<Ticket[]>("tickets"),
    role === "citizen" || role === "verifier"
      ? safeApi<Report[]>("reports")
      : Promise.resolve({ data: [] as Report[] }),
    role === "verifier" || role === "staff"
      ? Promise.resolve({ data: null as Catalog | null })
      : safeApi<Catalog>("catalog"),
  ]);
  if ("error" in tickets) return tickets;
  if ("error" in reports) return reports;
  if ("error" in catalog) return catalog;
  return {
    data: {
      tickets: tickets.data,
      reports: reports.data,
      catalog: catalog.data,
    },
  };
}

export function useQueue({ identity }: WorkspaceProps) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<Result<Queue> | null>(null);
  const { role } = identity;

  useEffect(() => {
    let active = true;
    readQueue(role).then((result) => {
      if (active) setResponse(result);
    });
    return () => {
      active = false;
    };
  }, [role, revision]);

  function reload() {
    setResponse(null);
    setRevision((n) => n + 1);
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
