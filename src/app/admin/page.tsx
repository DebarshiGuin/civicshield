"use client";

import React, { Suspense, useState } from "react";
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
} from "@/lib/contracts";
import { CATEGORY_LABELS } from "@/lib/ui/format";
import { postJson } from "@/lib/ui/api";
import { Workspace } from "@/components/shared/shell";
import { type WorkspaceProps, useQueue } from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  CopyId,
  EscalationBadge,
  LoadingState,
  StatGrid,
  TicketStatusBadge,
} from "@/components/shared/status";
import { canAssign, ManualAssignForm } from "@/components/management/assign-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

function AdminContent(props: WorkspaceProps) {
  const { preview } = props;
  const { tickets: allTickets, catalog, loading, error, reload: loadData } = useQueue(props);
  const tickets = allTickets.filter(canAssign);
  const [saving, setSaving] = useState(false);
  const [deptId, setDeptId] = useState("");
  const [ruleId, setRuleId] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptActive, setDeptActive] = useState(true);
  const [deptMsg, setDeptMsg] = useState<string | null>(null);
  const [deptErr, setDeptErr] = useState<{ code: string; message: string } | null>(null);

  const [ruleCity, setRuleCity] = useState<"durgapur" | "bardhaman">("durgapur");
  const [ruleWard, setRuleWard] = useState("demo-1");
  const [ruleCategory, setRuleCategory] = useState<
    "pothole" | "manhole" | "drain" | "wiring" | "other"
  >("pothole");
  const [chosenDept, setRuleDeptId] = useState("");
  const activeDepartments = catalog?.departments.filter(d => d.active) ?? [];
  const ruleDeptId = chosenDept || activeDepartments[0]?.id || "";
  const [ruleMsg, setRuleMsg] = useState<string | null>(null);
  const [ruleErr, setRuleErr] = useState<{ code: string; message: string } | null>(null);

  const [dlPriority, setDlPriority] = useState<"low" | "medium" | "high">("medium");
  const [dlAck, setDlAck] = useState<string | null>(null);
  const [dlResolve, setDlResolve] = useState<string | null>(null);
  const deadline = catalog?.deadlines.find(d => d.priority === dlPriority);
  const ack = dlAck ?? deadline?.ack_hours ?? "";
  const resolve = dlResolve ?? deadline?.resolve_hours ?? "";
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

  const [choice, setSelectedTicketId] = useState<string | null>(null);
  const selectedTicket = tickets.find(t => t.id === choice) ?? tickets[0];


  async function saveDepartment(e: React.FormEvent) {
    e.preventDefault();
    setDeptErr(null);
    setDeptMsg(null);
    const parsed = DepartmentUpsert.safeParse({
      id: deptId || undefined,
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
    setSaving(true);
    const res = await postJson("admin/departments", parsed.data);
    setSaving(false);
    if ("error" in res) {
      setDeptErr(res.error);
    } else {
      setDeptMsg("Department saved.");
      setDeptName("");
      setDeptId("");
      setDeptActive(true);
      void loadData();
    }
  }

  async function saveRule(e: React.FormEvent) {
    e.preventDefault();
    setRuleErr(null);
    setRuleMsg(null);
    if (!activeDepartments.some(d => d.id === ruleDeptId)) {
      setRuleErr({ code: "BAD_REQUEST", message: "Choose an active department." });
      return;
    }
    const parsed = RoutingUpsert.safeParse({
      id: ruleId || undefined,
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
    setSaving(true);
    const res = await postJson("admin/rules", parsed.data);
    setSaving(false);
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
      ack_hours: Number(ack),
      resolve_hours: Number(resolve),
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
    setSaving(true);
    const res = await postJson("admin/deadlines", parsed.data);
    setSaving(false);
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
        "Synthetic preview only: the scheduler only runs in a signed-in administrator session."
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



  return (
    <>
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

          {error ? null : loading ? (
            <LoadingState label="Loading configuration and tickets…" />
          ) : catalog ? (
            <div className="space-y-6">
              <StatGrid
                items={[
                  {
                    label: "Active departments",
                    value: catalog.departments.filter((d) => d.active).length,
                  },
                  { label: "Routing rules", value: catalog.rules.length },
                  {
                    label: "Unassigned tickets",
                    value: tickets.length,
                    tone: tickets.length > 0 ? "warning" : "default",
                  },
                  {
                    label: "Total tracked tickets",
                    value: allTickets.length,
                  },
                ]}
              />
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
                      {deptMsg && (
                        <Alert variant={preview ? "info" : "success"}>{deptMsg}</Alert>
                      )}
                      {deptErr && <ApiErrorBanner error={deptErr} context="Department upsert failed" />}
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-dept">Department to edit</Label>
                        <Select id="edit-dept" value={deptId} onChange={e => {
                          const dept = catalog.departments.find(d => d.id === e.target.value);
                          setDeptId(dept?.id ?? "");
                          setDeptName(dept?.name ?? "");
                          setDeptActive(dept?.active ?? true);
                          setDeptMsg(null);
                          setDeptErr(null);
                        }}>
                          <option value="">New department</option>
                          {catalog.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="dept-name">Department name</Label>
                        <Input
                          id="dept-name"
                          placeholder="e.g. Demo Parks"
                          value={deptName}
                          onChange={(e) => setDeptName(e.target.value)}
                        />
                      </div>
                      <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary"
                          checked={deptActive}
                          onChange={(e) => setDeptActive(e.target.checked)}
                        />
                        Active for routing
                      </label>
                      <Button type="submit" size="sm" disabled={saving}>Save department</Button>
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
                      {dlMsg && (
                        <Alert variant={preview ? "info" : "success"}>{dlMsg}</Alert>
                      )}
                      {dlErr && <ApiErrorBanner error={dlErr} context="Deadline update failed" />}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label htmlFor="dl-priority">Priority</Label>
                          <Select
                            id="dl-priority"
                            value={dlPriority}
                            onChange={(e) => {
                              setDlPriority(e.target.value as typeof dlPriority);
                              setDlAck(null);
                              setDlResolve(null);
                            }}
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
                            value={ack}
                            onChange={(e) => setDlAck(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="dl-resolve">Resolve hrs</Label>
                          <Input
                            id="dl-resolve"
                            type="number"
                            value={resolve}
                            onChange={(e) => setDlResolve(e.target.value)}
                          />
                        </div>
                      </div>
                      <Button type="submit" size="sm" disabled={saving}>Update deadline rule</Button>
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
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-rule">Routing rule to edit</Label>
                      <Select id="edit-rule" value={ruleId} onChange={e => {
                        const rule = catalog.rules.find(r => r.id === e.target.value);
                        setRuleId(rule?.id ?? "");
                        setRuleCity(rule?.city ?? "durgapur");
                        setRuleWard(rule?.ward ?? "demo-1");
                        setRuleCategory(rule?.category ?? "pothole");
                        setRuleDeptId(rule?.department_id ?? "");
                        setRuleMsg(null);
                        setRuleErr(null);
                      }}>
                        <option value="">New routing rule</option>
                        {catalog.rules.map(r => <option key={r.id} value={r.id}>{r.city} / {r.ward} / {r.category}</option>)}
                      </Select>
                    </div>
                    {ruleMsg && (
                      <Alert variant={preview ? "info" : "success"}>{ruleMsg}</Alert>
                    )}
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
                          value={activeDepartments.some(d => d.id === ruleDeptId) ? ruleDeptId : ""}
                          onChange={(e) => setRuleDeptId(e.target.value)}
                        >
                          <option value="" disabled>Choose an active department</option>
                          {activeDepartments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </Select>
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={saving}>Save routing rule</Button>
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
                      Only unassigned tickets can be assigned.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1">
                      <Label htmlFor="admin-ticket-select">Select ticket</Label>
                      <Select
                        id="admin-ticket-select"
                        disabled={!tickets.length}
                        value={selectedTicket?.id ?? ""}
                        onChange={(e) => setSelectedTicketId(e.target.value)}
                      >
                        {!tickets.length && <option value="">No unassigned tickets</option>}
                        {tickets.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.id.slice(0, 8)}…{t.id.slice(-4)} · {t.status} · {deptNameById(t.department_id)}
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
    </>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading admin console…" />}>
      <Workspace role="admin" content={AdminContent} />
    </Suspense>
  );
}
