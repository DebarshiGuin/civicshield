"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  Clock,
  Play,
  RefreshCw,
  Route as RouteIcon,
  Settings,
} from "lucide-react";
import {
  DeadlineInput,
  DepartmentUpsert,
  RoutingUpsert,
  type Catalog,
  type Ticket,
} from "@/lib/contracts";
import { CATEGORY_LABELS, isPreviewParam } from "@/lib/ui/format";
import { postJson, safeApi } from "@/lib/ui/api";
import { useSession } from "@/lib/ui/use-session";
import { uiCatalog, uiTickets } from "@/fixtures/ui";
import { AppShell, RoleGate } from "@/components/shared/shell";
import {
  ApiErrorBanner,
  CopyId,
  EscalationBadge,
  LoadingState,
  TicketStatusBadge,
} from "@/components/shared/status";
import { ManualAssignForm } from "@/components/management/assign-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

function AdminContent() {
  const searchParams = useSearchParams();
  const preview = isPreviewParam(searchParams.get("preview"));
  const { identity, loading: sessionLoading, error: sessionError, refresh: refreshSession, logout } =
    useSession({ preview, previewRole: "admin" });

  const [catalog, setCatalog] = useState<Catalog | null>(preview ? uiCatalog : null);
  const [tickets, setTickets] = useState<Ticket[]>(preview ? uiTickets : []);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [deptName, setDeptName] = useState("");
  const [deptActive, setDeptActive] = useState(true);
  const [deptMsg, setDeptMsg] = useState<string | null>(null);
  const [deptErr, setDeptErr] = useState<{ code: string; message: string } | null>(null);

  const [ruleCity, setRuleCity] = useState<"durgapur" | "bardhaman">("durgapur");
  const [ruleWard, setRuleWard] = useState("demo-1");
  const [ruleCategory, setRuleCategory] = useState<
    "pothole" | "manhole" | "drain" | "wiring" | "other"
  >("pothole");
  const [ruleDeptId, setRuleDeptId] = useState(
    preview ? uiCatalog.departments[0]?.id ?? "" : ""
  );
  const [ruleMsg, setRuleMsg] = useState<string | null>(null);
  const [ruleErr, setRuleErr] = useState<{ code: string; message: string } | null>(null);

  const [dlPriority, setDlPriority] = useState<"low" | "medium" | "high">("medium");
  const [dlAck, setDlAck] = useState(24);
  const [dlResolve, setDlResolve] = useState(168);
  const [dlMsg, setDlMsg] = useState<string | null>(null);
  const [dlErr, setDlErr] = useState<{ code: string; message: string } | null>(null);

  const [schedRunning, setSchedRunning] = useState(false);
  const [schedResult, setSchedResult] = useState<{
    run_id: string;
    source: string;
    escalations_created: number;
  } | null>(null);
  const [schedErr, setSchedErr] = useState<{ code: string; message: string } | null>(null);
  const [schedNotice, setSchedNotice] = useState<string | null>(null);

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    preview
      ? uiTickets.find((t) => t.status === "unassigned")?.id ?? uiTickets[0]?.id ?? null
      : null
  );

  const loadData = useCallback(async () => {
    if (preview) {
      setCatalog(uiCatalog);
      setTickets(uiTickets);
      setRuleDeptId((prev) => prev || uiCatalog.departments[0]?.id || "");
      setSelectedTicketId(
        (prev) =>
          prev ??
          uiTickets.find((t) => t.status === "unassigned")?.id ??
          uiTickets[0]?.id ??
          null
      );
      setError(null);
      setLoading(false);
      return;
    }
    if (!identity) return;
    setLoading(true);
    setError(null);
    const [cRes, tRes] = await Promise.all([
      safeApi<Catalog>("catalog"),
      safeApi<Ticket[]>("tickets"),
    ]);
    if ("error" in cRes) {
      setError(cRes.error);
    } else {
      setCatalog(cRes.data);
      setRuleDeptId((prev) => prev || cRes.data.departments[0]?.id || "");
    }
    if ("error" in tRes) {
      setError((prev) => prev ?? tRes.error);
    } else {
      setTickets(tRes.data);
      setSelectedTicketId(
        (prev) =>
          prev ??
          tRes.data.find((t) => t.status === "unassigned")?.id ??
          tRes.data[0]?.id ??
          null
      );
    }
    setLoading(false);
  }, [identity, preview]);

  useEffect(() => {
    if (preview || sessionLoading || !identity) return;
    let active = true;
    (async () => {
      const [cRes, tRes] = await Promise.all([
        safeApi<Catalog>("catalog"),
        safeApi<Ticket[]>("tickets"),
      ]);
      if (!active) return;
      if ("error" in cRes) {
        setError(cRes.error);
      } else {
        setCatalog(cRes.data);
        setRuleDeptId((prev) => prev || cRes.data.departments[0]?.id || "");
        setError(null);
      }
      if ("error" in tRes) {
        setError((prev) => prev ?? tRes.error);
      } else {
        setTickets(tRes.data);
        setSelectedTicketId(
          (prev) =>
            prev ??
            tRes.data.find((t) => t.status === "unassigned")?.id ??
            tRes.data[0]?.id ??
            null
        );
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [preview, sessionLoading, identity]);

  const effectiveLoading = !preview && !sessionLoading && !identity ? false : loading;

  async function saveDepartment(e: React.FormEvent) {
    e.preventDefault();
    setDeptErr(null);
    setDeptMsg(null);
    const parsed = DepartmentUpsert.safeParse({
      name: deptName.trim(),
      active: deptActive,
    });
    if (!parsed.success) {
      setDeptErr({
        code: "BAD_REQUEST",
        message: "Department name must be 2–100 characters.",
      });
      return;
    }
    if (preview) {
      setDeptMsg(
        `Synthetic preview only: validated department "${parsed.data.name}". Not persisted.`
      );
      return;
    }
    const res = await postJson("admin/departments", parsed.data);
    if ("error" in res) {
      setDeptErr(res.error);
    } else {
      setDeptMsg("Department saved.");
      setDeptName("");
      void loadData();
    }
  }

  async function saveRule(e: React.FormEvent) {
    e.preventDefault();
    setRuleErr(null);
    setRuleMsg(null);
    const parsed = RoutingUpsert.safeParse({
      city: ruleCity,
      ward: ruleWard.trim(),
      category: ruleCategory,
      department_id: ruleDeptId,
    });
    if (!parsed.success) {
      setRuleErr({
        code: "BAD_REQUEST",
        message: parsed.error.issues[0]?.message ?? "Invalid routing rule.",
      });
      return;
    }
    if (preview) {
      setRuleMsg(
        `Synthetic preview only: validated route ${parsed.data.city}/${parsed.data.ward}/${parsed.data.category}. Not persisted.`
      );
      return;
    }
    const res = await postJson("admin/rules", parsed.data);
    if ("error" in res) {
      setRuleErr(res.error);
    } else {
      setRuleMsg("Routing rule saved.");
      void loadData();
    }
  }

  async function saveDeadline(e: React.FormEvent) {
    e.preventDefault();
    setDlErr(null);
    setDlMsg(null);
    const parsed = DeadlineInput.safeParse({
      priority: dlPriority,
      ack_hours: Number(dlAck),
      resolve_hours: Number(dlResolve),
    });
    if (!parsed.success) {
      setDlErr({
        code: "BAD_REQUEST",
        message:
          "Resolution hours must exceed acknowledgement hours (integers: ack 1–720, resolve 2–2160).",
      });
      return;
    }
    if (preview) {
      setDlMsg(
        `Synthetic preview only: validated deadline rule for ${parsed.data.priority} (${parsed.data.ack_hours}h / ${parsed.data.resolve_hours}h). Not persisted.`
      );
      return;
    }
    const res = await postJson("admin/deadlines", parsed.data);
    if ("error" in res) {
      setDlErr(res.error);
    } else {
      setDlMsg("Deadline rule updated.");
      void loadData();
    }
  }

  async function runScheduler() {
    setSchedErr(null);
    setSchedResult(null);
    setSchedNotice(null);
    if (preview) {
      setSchedNotice(
        "Synthetic preview only: manual escalation scheduler run (POST /api/admin/scheduler) is unavailable without Stage B backend."
      );
      return;
    }
    setSchedRunning(true);
    const res = await postJson<{
      run_id: string;
      source: "manual";
      escalations_created: number;
    }>("admin/scheduler", {});
    setSchedRunning(false);
    if ("error" in res) {
      setSchedErr(res.error);
    } else {
      setSchedResult(res.data);
      void loadData();
    }
  }

  const deptNameById = (id: string | null) =>
    id
      ? catalog?.departments.find((d) => d.id === id)?.name ?? id.slice(0, 8)
      : "Unassigned";

  const selectedTicket = tickets.find((t) => t.id === selectedTicketId) ?? null;

  return (
    <AppShell identity={identity} preview={preview} onLogout={logout}>
      <RoleGate
        identity={identity}
        loading={sessionLoading}
        error={sessionError}
        requiredRole="admin"
        preview={preview}
        onRetry={refreshSession}
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Administrator console
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Manage departments, routing rules, SLA deadlines, manual ticket
                assignment (including unassigned), and manual escalation runs.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh catalog
            </Button>
          </div>

          {error && (
            <ApiErrorBanner error={error} context="Failed to load admin catalog" onRetry={loadData} />
          )}

          {effectiveLoading ? (
            <LoadingState label="Loading configuration and tickets…" />
          ) : catalog ? (
            <div className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>Departments ({catalog.departments.length})</CardTitle>
                    </div>
                    <CardDescription>
                      No destructive delete — disable departments instead.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <ul className="divide-y divide-border text-sm">
                      {catalog.departments.map((d) => (
                        <li key={d.id} className="flex items-center justify-between py-2">
                          <span className="font-medium text-foreground">{d.name}</span>
                          <Badge variant={d.active ? "success" : "neutral"}>
                            {d.active ? "Active" : "Disabled"}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                    <form onSubmit={saveDepartment} className="space-y-3 border-t border-border pt-4">
                      {deptMsg && <Alert variant="info">{deptMsg}</Alert>}
                      {deptErr && <ApiErrorBanner error={deptErr} context="Department upsert failed" />}
                      <div className="space-y-1">
                        <Label htmlFor="dept-name">Add / upsert department</Label>
                        <Input
                          id="dept-name"
                          placeholder="e.g. Demo Parks"
                          value={deptName}
                          onChange={(e) => setDeptName(e.target.value)}
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-foreground">
                        <input
                          type="checkbox"
                          checked={deptActive}
                          onChange={(e) => setDeptActive(e.target.checked)}
                        />
                        Active for routing
                      </label>
                      <Button type="submit" size="sm">Save department</Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>SLA deadline rules</CardTitle>
                    </div>
                    <CardDescription>
                      Snapshotted on ticket assignment in UTC hours.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-border text-xs text-muted-foreground">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Priority</th>
                            <th className="py-2 pr-3 font-medium">Ack (hrs)</th>
                            <th className="py-2 font-medium">Resolve (hrs)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {catalog.deadlines.map((dl) => (
                            <tr key={dl.priority}>
                              <td className="py-2 pr-3 font-medium uppercase">{dl.priority}</td>
                              <td className="py-2 pr-3 font-mono">{dl.ack_hours}</td>
                              <td className="py-2 font-mono">{dl.resolve_hours}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <form onSubmit={saveDeadline} className="space-y-3 border-t border-border pt-4">
                      {dlMsg && <Alert variant="info">{dlMsg}</Alert>}
                      {dlErr && <ApiErrorBanner error={dlErr} context="Deadline update failed" />}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <Label htmlFor="dl-priority">Priority</Label>
                          <Select
                            id="dl-priority"
                            value={dlPriority}
                            onChange={(e) =>
                              setDlPriority(e.target.value as "low" | "medium" | "high")
                            }
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="dl-ack">Ack hrs</Label>
                          <Input
                            id="dl-ack"
                            type="number"
                            value={dlAck}
                            onChange={(e) => setDlAck(Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="dl-resolve">Resolve hrs</Label>
                          <Input
                            id="dl-resolve"
                            type="number"
                            value={dlResolve}
                            onChange={(e) => setDlResolve(Number(e.target.value))}
                          />
                        </div>
                      </div>
                      <Button type="submit" size="sm">Update deadline rule</Button>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <RouteIcon className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle>Routing rules ({catalog.rules.length})</CardTitle>
                  </div>
                  <CardDescription>
                    Exact match on city + ward + category. Missing or inactive
                    rules leave approved tickets unassigned.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-border text-xs text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3 font-medium">City</th>
                          <th className="py-2 pr-3 font-medium">Ward</th>
                          <th className="py-2 pr-3 font-medium">Category</th>
                          <th className="py-2 font-medium">Department</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {catalog.rules.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2 pr-3 capitalize">{r.city}</td>
                            <td className="py-2 pr-3 font-mono text-xs">{r.ward}</td>
                            <td className="py-2 pr-3">{CATEGORY_LABELS[r.category]}</td>
                            <td className="py-2">{deptNameById(r.department_id)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <form onSubmit={saveRule} className="space-y-3 border-t border-border pt-4">
                    {ruleMsg && <Alert variant="info">{ruleMsg}</Alert>}
                    {ruleErr && <ApiErrorBanner error={ruleErr} context="Routing rule failed" />}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <div className="space-y-1">
                        <Label htmlFor="rule-city">City</Label>
                        <Select
                          id="rule-city"
                          value={ruleCity}
                          onChange={(e) => setRuleCity(e.target.value as "durgapur" | "bardhaman")}
                        >
                          <option value="durgapur">Durgapur</option>
                          <option value="bardhaman">Bardhaman</option>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="rule-ward">Ward</Label>
                        <Input
                          id="rule-ward"
                          value={ruleWard}
                          onChange={(e) => setRuleWard(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="rule-category">Category</Label>
                        <Select
                          id="rule-category"
                          value={ruleCategory}
                          onChange={(e) =>
                            setRuleCategory(
                              e.target.value as "pothole" | "manhole" | "drain" | "wiring" | "other"
                            )
                          }
                        >
                          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>{label}</option>
                          ))}
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="rule-dept">Department</Label>
                        <Select
                          id="rule-dept"
                          value={ruleDeptId}
                          onChange={(e) => setRuleDeptId(e.target.value)}
                        >
                          {catalog.departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </Select>
                      </div>
                    </div>
                    <Button type="submit" size="sm">Save routing rule</Button>
                  </form>
                </CardContent>
              </Card>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Settings className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>Manual ticket assignment</CardTitle>
                    </div>
                    <CardDescription>
                      Includes unassigned tickets when no exact routing rule
                      matched.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1">
                      <Label htmlFor="admin-ticket-select">Select ticket</Label>
                      <Select
                        id="admin-ticket-select"
                        value={selectedTicketId ?? ""}
                        onChange={(e) => setSelectedTicketId(e.target.value)}
                      >
                        {tickets.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.id.slice(0, 8)} · {t.status} · {deptNameById(t.department_id)}
                            {t.escalated ? " [ESCALATED]" : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {selectedTicket && (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <TicketStatusBadge status={selectedTicket.status} />
                          <EscalationBadge escalated={selectedTicket.escalated} />
                          <CopyId id={selectedTicket.id} label="ticket ID" />
                        </div>
                        <ManualAssignForm
                          key={selectedTicket.id}
                          ticket={selectedTicket}
                          departments={catalog.departments}
                          preview={preview}
                          onAssigned={loadData}
                        />
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Manual escalation scheduler run</CardTitle>
                    <CardDescription>
                      Triggers the same escalation check as Cron, visibly tagged
                      with <code className="text-xs">source: &quot;manual&quot;</code>.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {schedNotice && <Alert variant="info">{schedNotice}</Alert>}
                    {schedErr && (
                      <ApiErrorBanner error={schedErr} context="Scheduler run failed" />
                    )}
                    {schedResult && (
                      <Alert variant="success" title="Manual run completed">
                        <p>
                          Source: <strong>{schedResult.source}</strong> · Escalations
                          created: <strong>{schedResult.escalations_created}</strong>
                        </p>
                        <p className="mt-1 text-xs">
                          Run ID: <CopyId id={schedResult.run_id} label="run ID" />
                        </p>
                      </Alert>
                    )}
                    <Button
                      variant="warning"
                      size="sm"
                      onClick={runScheduler}
                      disabled={schedRunning}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      {schedRunning ? "Running check…" : "Run escalation check (manual)"}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}
        </div>
      </RoleGate>
    </AppShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading admin console…" />}>
      <AdminContent />
    </Suspense>
  );
}
