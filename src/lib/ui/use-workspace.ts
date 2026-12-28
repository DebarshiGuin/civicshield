"use client";

import { useEffect, useRef, useState } from "react";
import {
  Id,
  type Catalog,
  type ErrorCode,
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
  proofs: Ticket[];
  reopens: Ticket[];
  proofCursor?: string;
  reopenCursor?: string;
};

async function readPage<T extends { id: string }>(
  path: string, signal: AbortSignal, previous?: T[], cursor?: string,
): Promise<Result<T[]> & { nextCursor?: string }> {
  if (previous && !cursor) return { data: previous };
  const result = await safeApi<T[]>(path + (cursor ? (path.includes("?") ? "&cursor=" : "?cursor=") + encodeURIComponent(cursor) : ""), {signal});
  if ("error" in result || !previous) return result;
  const seen = new Set(previous.map(row => row.id));
  return { ...result, data: [...previous, ...result.data.filter(row => !seen.has(row.id))] };
}

async function readQueue(role: Identity["role"], signal: AbortSignal, params:string, reviewState:string, previous?: Queue): Promise<Result<Queue>> {
  const review = role === "verifier";
  const path = role === "admin" ? "tickets?status=unassigned"
    : review ? "tickets?status=closed" : "tickets";
  const empty = {data: [] as Ticket[], nextCursor: undefined};
  const url=(path:string)=>params?path+(path.includes("?")?"&":"?")+params:path;
  const show=(state:string)=>review && (!reviewState||reviewState==="all"||reviewState===state);
  const [tickets, proofs, reopens, reports, catalog] = await Promise.all([
    !review||show("closed") ? readPage<Ticket>(url(path),signal,previous?.tickets,previous?.ticketCursor) : empty,
    show("proof_pending") ? readPage<Ticket>(url("tickets?status=proof_pending"),signal,previous?.proofs,previous?.proofCursor) : empty,
    show("reopen_pending") ? readPage<Ticket>(url("tickets?status=reopen_pending"),signal,previous?.reopens,previous?.reopenCursor) : empty,
    role === "citizen" || role === "verifier"
      ? readPage<Report>(url(review ? "reports?status=pending" : "reports"),signal,previous?.reports,previous?.reportCursor)
      : Promise.resolve({ data: [] as Report[], nextCursor: undefined }),
    previous || role === "citizen" || role === "verifier" || role === "staff"
      ? Promise.resolve({ data: previous?.catalog ?? null })
      : safeApi<Catalog>("catalog",{signal}),
  ]);
  if ("error" in proofs) return proofs;
  if ("error" in reopens) return reopens;
  if ("error" in tickets) return tickets;
  if ("error" in reports) return reports;
  if ("error" in catalog) return catalog;
  return { data: {
    proofs:proofs.data, reopens:reopens.data,
    proofCursor:proofs.nextCursor, reopenCursor:reopens.nextCursor,
    tickets:tickets.data, reports:reports.data, catalog:catalog.data,
    reportCursor:reports.nextCursor, ticketCursor:tickets.nextCursor,
  } };
}

export function useQueue({ identity }: WorkspaceProps, filters:Record<string,string>={}) {
  const {reviewState="",...rest}=filters;
  const params=new URLSearchParams(Object.entries(rest).filter(([name,value])=>value && !(name==="view" && value==="all") && !(name==="sort" && value==="latest"))).toString();
  const key=JSON.stringify([identity.id,identity.role,identity.department_id,params,reviewState]);
  const [received,setReceived]=useState("");
  const [notice,setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<Result<Queue> | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<{code:ErrorCode; message:string} | null>(null);
  const request = useRef<AbortController | null>(null);
  const { role } = identity;

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const timer=setTimeout(()=>readQueue(role,controller.signal,params,reviewState).then((result) => {
      if (!controller.signal.aborted) {setReceived(key);setResponse(result);setMoreError(null);setLoadingMore(false);}
    }).catch(error => { if (!controller.signal.aborted) throw error; }),params.includes("q=")?300:0);
    return () => {clearTimeout(timer);controller.abort();};
  }, [role,key,params,reviewState,revision]);

  function reload() {
    setNotice("");
    request.current?.abort();
    setLoadingMore(false);
    setResponse(null);
    setRevision((n) => n + 1);
  }

  async function loadMore() {
    const signal = request.current?.signal;
    if (loadingMore || !queue || !signal || signal.aborted) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const result = await readQueue(role,signal,params,reviewState,queue);
      if (signal.aborted) return;
      if ("error" in result && ["UNAVAILABLE", "INTERNAL", "RATE_LIMITED"].includes(result.error.code)) {
        // Retry the same cursors. Never retain results for a denied or invalid scope.
        setMoreError(result.error);
      } else {
        setResponse(result);
      }
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      if (!signal.aborted) setLoadingMore(false);
    }
  }

  const queue = key===received && response && "data" in response ? response.data : null;
  const tickets = queue && role === "verifier"
    ? Array.from(new Map([...queue.proofs,...queue.reopens,...queue.tickets].map(t=>[t.id,t])).values())
    : queue?.tickets ?? [];
  return {
    notice,
    completed(message:string) { reload(); setNotice(message); },
    reopens: queue?.reopens ?? [],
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
    error: key===received && response && "error" in response ? response.error : null,
    loading: key!==received || !response,
    hasMore: Boolean(queue?.reopenCursor || queue?.proofCursor || queue?.ticketCursor || queue?.reportCursor),
    moreError: queue ? moreError : null,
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
  const key = [identity.id, identity.role, identity.department_id, id, revision, retry].join(":");
  const valid = Id.safeParse(id).success;

  useEffect(() => {
    if (!valid || !id) return;
    const controller=new AbortController();
    const {signal}=controller;
    safeApi<TicketDetail>(`tickets/${id}`,{signal}).then(result => {
      if (!signal.aborted) setResponse({key,result});
    }).catch(error => { if (!signal.aborted) throw error; });
    return () => controller.abort();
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
