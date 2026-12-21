"use client";

import { useEffect, useState } from "react";
import { Id, type Identity, type Catalog, type Report, type Ticket, type TicketDetail, type Result } from "@/lib/contracts";
import { uiCatalog, uiTickets, uiReports, getPreviewDetail } from "@/fixtures/ui";
import { safeApi } from "./api";

export type WorkspaceProps = { identity: Identity; preview: boolean };
type Queue = { reports: Report[]; tickets: Ticket[]; catalog: Catalog | null };

async function readQueue(role: Identity["role"]): Promise<Result<Queue>> {
  const [tickets, reports, catalog] = await Promise.all([
    safeApi<Ticket[]>("tickets"),
    role === "citizen" || role === "verifier" ? safeApi<Report[]>("reports") : { data: [] },
    role === "verifier" || role === "staff" ? { data: null } : safeApi<Catalog>("catalog"),
  ]);
  if ("error" in tickets) return tickets;
  if ("error" in reports) return reports;
  if ("error" in catalog) return catalog;
  return { data: { tickets: tickets.data, reports: reports.data, catalog: catalog.data } };
}

export function useQueue({ identity, preview }: WorkspaceProps) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<Result<Queue> | null>(null);
  const { role } = identity;

  useEffect(() => {
    if (preview) return;
    let active = true;
    readQueue(role).then(result => {
      if (active) setResponse(result);
    });
    return () => { active = false; };
  }, [role, preview, revision]);

  function reload() {
    if (preview) return;
    setResponse(null);
    setRevision(n => n + 1);
  }

  const queue = preview
    ? { reports: uiReports, tickets: uiTickets, catalog: uiCatalog }
    : response && "data" in response ? response.data : null;
  const tickets = queue?.tickets ?? [];
  return {
    tickets: role === "staff"
      ? tickets.filter(t => identity.department_id && t.department_id === identity.department_id)
      : role === "supervisor" && preview
        ? tickets.filter(t => t.escalated || getPreviewDetail(t.id)?.complaints.length)
        : tickets,
    reports: (queue?.reports ?? []).filter(r => role !== "citizen" || r.citizen_id === identity.id),
    catalog: queue?.catalog ?? null,
    error: response && "error" in response ? response.error : null,
    loading: !preview && !response,
    reload,
    revision,
  };
}

// Bind the result to both the selection and refresh. An earlier response must
// never populate the next ticket's evidence or review controls.
export function useTicketDetail(id: string | null, { preview, identity }: WorkspaceProps, revision = 0) {
  const [retry, setRetry] = useState(0);
  const [response, setResponse] = useState<{ key: string; result: Result<TicketDetail> } | null>(null);
  const key = `${id}:${revision}:${retry}`;
  const valid = Id.safeParse(id).success;
  useEffect(() => {
    if (preview || !valid) return;
    let active = true;
    safeApi<TicketDetail>(`tickets/${id}`).then(result => {
      if (active) setResponse({ key, result });
    });
    return () => { active = false; };
  }, [id, key, preview, valid]);

  const result = response?.key === key ? response.result : null;
  const detail = preview && id && valid ? getPreviewDetail(id)
    : result && "data" in result ? result.data : null;
  const mismatch = detail && (
    detail.ticket.id !== id ||
    (identity.role === "citizen" && detail.report.citizen_id !== identity.id) ||
    (identity.role === "staff" && detail.ticket.department_id !== identity.department_id) ||
    (identity.role === "supervisor" && !detail.ticket.escalated && !detail.complaints.length) ||
    [detail.events, detail.proofs, detail.complaints, detail.escalations, detail.reopen_requests]
      .some(rows => rows.some(row => row.ticket_id !== id))
  );
  const error = id && (!valid || mismatch || (preview && !detail))
    ? { code: "NOT_FOUND", message: "No matching ticket detail." }
    : result && "error" in result ? result.error : null;
  return { detail: error ? null : detail, error, loading: Boolean(id && !error && !detail), reload: () => setRetry(n => n + 1) };
}
