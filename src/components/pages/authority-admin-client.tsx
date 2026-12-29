"use client";

import { QueueHeader } from "./queue";
import React, { useState } from "react";
import {
  Building2,
  Clock,
  Play,
  Route as RouteIcon,
  Settings,
} from "lucide-react";
import {
  DeadlineInput,
  DepartmentUpsert,
  RoutingUpsert,
} from "@/lib/contracts";
import { CATEGORY_LABELS, CITY_LABELS, cityLabel } from "@/lib/ui/format";
import { postJson } from "@/lib/ui/api";
import { AuthorityWorkspace } from "@/components/authority/authority-shell";
import { ReportSummary } from "@/components/shared/ticket-timeline";
import { type WorkspaceProps, useTicketDetail, useQueue } from "@/lib/ui/use-workspace";
import {
  ApiErrorBanner,
  CopyId,
  EscalationBadge,
  LoadingState,
  TicketStatusBadge,
} from "@/components/shared/status";
import {
  canAssign,
  ManualAssignForm,
} from "@/components/management/assign-form";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { fetchServiceAreas } from "@/lib/ui/api";
import type { ServiceArea } from "@/lib/contracts";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

function AdminContent(props: WorkspaceProps) {
  const queue = useQueue(props);
  const [areas,setAreas]=useState<ServiceArea[]|null>(null);
  React.useEffect(()=>{
    const ctrl=new AbortController();
    fetchServiceAreas(ctrl.signal).then(r=>{if(!ctrl.signal.aborted)setAreas("data" in r?r.data:[]);}).catch(()=>{if(!ctrl.signal.aborted)setAreas([]);});
    return ()=>ctrl.abort();
  },[queue.revision]);
  const {
    tickets: allTickets,
    catalog,
    loading,
    error,
    reload,
  } = queue;
  const tickets = allTickets.filter(canAssign);

  const [section, setSection] = useState("operations");
  const [saving, setSaving] = useState(false);
  const [deptId, setDeptId] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptActive, setDeptActive] = useState(true);
  const [deptMsg, setDeptMsg] = useState<string | null>(null);
  const [deptErr, setDeptErr] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [ruleSearch, setRuleSearch] = useState("");
  const [ruleId, setRuleId] = useState("");
  const [ruleCity, setRuleCity] = useState<"durgapur" | "bardhaman">(
    "durgapur"
  );
  const [ruleWard, setRuleWard] = useState("");
  const [ruleCategory, setRuleCategory] = useState<
    keyof typeof CATEGORY_LABELS
  >("pothole");
  const [chosenDept, setRuleDeptId] = useState("");
  const activeDepartments = catalog?.departments.filter((d) => d.active) ?? [];
  const ruleDeptId = chosenDept || activeDepartments[0]?.id || "";
  const wards = (catalog?.wards ?? []).filter(w => w.city === ruleCity)
    .map(w => w.ward).sort((a,b) => a.localeCompare(b, "en", {numeric:true}));
  const validWard = wards.includes(ruleWard);
  const [ruleMsg, setRuleMsg] = useState<string | null>(null);
  const [ruleErr, setRuleErr] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [dlPriority, setDlPriority] = useState<"low" | "medium" | "high">(
    "medium"
  );
  const [dlAck, setDlAck] = useState<string | null>(null);
  const [dlResolve, setDlResolve] = useState<string | null>(null);
  const deadline = catalog?.deadlines.find((d) => d.priority === dlPriority);
  const ack = dlAck ?? deadline?.ack_hours ?? "";
  const resolve = dlResolve ?? deadline?.resolve_hours ?? "";
  const [dlMsg, setDlMsg] = useState<string | null>(null);
  const [dlErr, setDlErr] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [schedRunning, setSchedRunning] = useState(false);
  const [schedResult, setSchedResult] = useState<{
    run_id: string;
    source: string;
    escalations_created: number;
  } | null>(null);
  const [schedErr, setSchedErr] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [choice, setSelectedTicketId] = useState<string | null>(null);
  const selectedTicket = tickets.find((t) => t.id === choice) ?? tickets[0];
  const selection = useTicketDetail(selectedTicket?.id ?? null,props,queue.revision);

  async function saveDepartment(e: React.FormEvent) {
    e.preventDefault();
    if (saving || schedRunning) return;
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
      reload();
    }
  }

  async function saveRule(e: React.FormEvent) {
    e.preventDefault();
    if (saving || schedRunning) return;
    setRuleErr(null);
    setRuleMsg(null);
    if (!validWard) {
      setRuleErr({code:"BAD_REQUEST",message:"Choose a configured ward for this city."});
      return;
    }
    if (!activeDepartments.some((d) => d.id === ruleDeptId)) {
      setRuleErr({
        code: "BAD_REQUEST",
        message: "Choose an active department.",
      });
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
    setSaving(true);
    const res = await postJson<{id:string}>("admin/rules", parsed.data);
    setSaving(false);
    if ("error" in res) {
      setRuleErr(res.error);
    } else {
      setRuleId(res.data.id);
      setRuleMsg("Routing rule saved.");
      reload();
    }
  }

  async function saveDeadline(e: React.FormEvent) {
    e.preventDefault();
    if (saving || schedRunning) return;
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
    setSaving(true);
    const res = await postJson("admin/deadlines", parsed.data);
    setSaving(false);
    if ("error" in res) {
      setDlErr(res.error);
    } else {
      setDlAck(null);
      setDlResolve(null);
      setDlMsg("Deadline rule updated.");
      reload();
    }
  }

  async function runScheduler() {
    setSchedErr(null);
    setSchedResult(null);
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
      reload();
    }
  }

  const deptNameById = (id: string | null) =>
    id
      ? (catalog?.departments.find((d) => d.id === id)?.name ?? id.slice(0, 8))
      : "Unassigned";

  const searchTerms = ruleSearch.toLowerCase().split(/\s+/).filter(Boolean);
  const matchingRules = catalog?.rules.filter((rule) => {
    if (!searchTerms.length) return true;
    const row = [
      rule.city, cityLabel(rule.city), rule.ward,
      CATEGORY_LABELS[rule.category], deptNameById(rule.department_id),
    ].join(" ").toLowerCase();
    return searchTerms.every((term) => row.includes(term));
  }) ?? [];

  // Keep the current selection available while narrowing the rule list.
  const editing = catalog?.rules.find((r) => r.id === ruleId);
  const editorRules = editing && !matchingRules.includes(editing)
    ? [editing, ...matchingRules]
    : matchingRules;

  return (
    <fieldset className="min-w-0 space-y-5" disabled={saving || schedRunning}>
      <legend className="sr-only">Administration controls</legend>
      <QueueHeader
        title="Administration"
        description="Manage service teams, routing rules and response deadlines."
        queue={queue}
        refreshLabel="Refresh catalog"
      />

      {saving && <p role="status" className="text-sm">Saving changes…</p>}
      <p className="text-sm text-muted-foreground">Reporting · {areas ? areas.map(a=>cityLabel(a.slug)+(a.reporting_enabled?" enabled":" paused")).join(" · ")||"Status unavailable":"Checking cities…"}</p>
      {error && (
        <ApiErrorBanner
          error={error}
          context="Failed to load admin catalog"
          onRetry={reload}
        />
      )}

      {error ? null : loading ? (
        <LoadingState label="Loading configuration…" />
      ) : catalog ? (
        <div className="space-y-5">
          <div role="group" aria-label="Administration sections" className="flex flex-wrap gap-1 border-b border-border pb-3">
            {[
              ["operations", "Assignment (" + tickets.length + ") & escalation"],
              ["service", "Departments & deadlines"],
              ["routing", "Routing rules"],
            ].map(([id, title]) => (
              <Button key={id} size="sm" variant={section === id ? "secondary" : "ghost"}
                aria-pressed={section === id} aria-controls={id} onClick={() => setSection(id)}
                className="aria-pressed:bg-selected-bg aria-pressed:text-primary">
                {title}
              </Button>
            ))}
          </div>
          <div id="service" hidden={section !== "service"} className="motion-enter grid items-start gap-6 lg:grid-cols-2">
            <Card id="departments" className="min-w-0 scroll-mt-32">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>
                    Departments ({catalog.departments.length})
                  </CardTitle>
                </div>
                <CardDescription>
                  Only active departments can receive new assignments.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul tabIndex={0} aria-label="Departments" className="max-h-52 divide-y divide-border overflow-y-auto text-sm">
                  {catalog.departments.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-3 py-2 pr-2"
                    >
                      <span className="font-medium text-foreground">
                        {d.name}
                      </span>
                      <Badge variant={d.active ? "success" : "neutral"}>
                        {d.active ? "Active" : "Disabled"}
                      </Badge>
                    </li>
                  ))}
                </ul>
                <form
                  onSubmit={saveDepartment}
                  onChange={() => {setDeptMsg(null);setDeptErr(null);}}
                  className="space-y-3 border-t border-border pt-4"
                >
                  {deptMsg && <Alert variant="success">{deptMsg}</Alert>}
                  {deptErr && (
                    <ApiErrorBanner
                      error={deptErr}
                      context="Department save failed"
                    />
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-dept">Department to edit</Label>
                    <Select
                      id="edit-dept"
                      value={deptId}
                      onChange={(e) => {
                        const dept = catalog.departments.find(
                          (d) => d.id === e.target.value
                        );
                        setDeptId(dept?.id ?? "");
                        setDeptName(dept?.name ?? "");
                        setDeptActive(dept?.active ?? true);
                        setDeptMsg(null);
                        setDeptErr(null);
                      }}
                    >
                      <option value="">New department</option>
                      {catalog.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="dept-name">Department name</Label>
                    <Input
                      id="dept-name"
                      placeholder="e.g. Roads Maintenance"
                      value={deptName}
                      onChange={(e) => setDeptName(e.target.value)}
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={deptActive}
                      onChange={(e) => setDeptActive(e.target.checked)}
                    />
                    Active for routing
                  </label>
                  <Button type="submit" size="sm" disabled={saving || schedRunning}>
                    Save department
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card id="deadlines" className="min-w-0 scroll-mt-32">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                  <CardTitle>SLA deadline rules</CardTitle>
                </div>
                <CardDescription>
                  Assignments use the deadline in effect when work is assigned.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="overflow-x-auto">
                  <table aria-label="Deadline rules in hours" className="w-full text-left text-sm tabular-nums">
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
                          <td className="py-2 pr-3 font-medium capitalize">
                            {dl.priority}
                          </td>
                          <td className="py-2 pr-3 tabular-nums">
                            {dl.ack_hours}
                          </td>
                          <td className="py-2 tabular-nums">
                            {dl.resolve_hours}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <form
                  onSubmit={saveDeadline}
                  onChange={() => {setDlMsg(null);setDlErr(null);}}
                  className="space-y-3 border-t border-border pt-4"
                >
                  {dlMsg && <Alert variant="success">{dlMsg}</Alert>}
                  {dlErr && (
                    <ApiErrorBanner
                      error={dlErr}
                      context="Deadline update failed"
                    />
                  )}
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
                  <Button type="submit" size="sm" disabled={saving || schedRunning}>
                    Update deadline rule
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card id="routing" hidden={section !== "routing"} className="motion-enter min-w-0 scroll-mt-32">
            <CardHeader>
              <div className="flex items-center gap-2">
                <RouteIcon
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>Routing rules ({catalog.rules.length})</CardTitle>
              </div>
              <CardDescription>
                Match a city, ward and category to an active department. Unmatched reports need manual assignment.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                <div className="min-w-0 flex-auto">
                  <Input
                    aria-label="Find routing rules"
                    type="search"
                    placeholder="City, ward, category or department"
                    value={ruleSearch}
                    onChange={(event) => setRuleSearch(event.target.value)}
                  />
                </div>
                <span className="text-xs tabular-nums text-muted-foreground" role="status">
                  {matchingRules.length} of {catalog.rules.length} rules
                </span>
              </div>
              <div
                className="max-h-72 overflow-auto"
                role="region"
                aria-label="Routing rule results"
                tabIndex={0}
              >
                <table aria-label="City and ward assignments" className="w-full min-w-[34rem] text-left text-sm">
                  <thead className="sticky top-0 border-b border-border bg-surface-muted text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">City</th>
                      <th className="py-2 pr-3 font-medium">Ward</th>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 font-medium">Department</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {!matchingRules.length && (
                      <tr>
                        <td colSpan={4} className="py-6 text-muted-foreground">
                          {catalog.rules.length ? "No rules match this search." : "No routing rules configured yet."}
                        </td>
                      </tr>
                    )}
                    {matchingRules.map((r) => (
                      <tr key={r.id} className={r.id === ruleId ? "bg-selected-bg" : "hover:bg-surface-muted"}>
                        <td className="px-3 py-2">{cityLabel(r.city)}</td>
                        <td className="py-2 pr-3 tabular-nums text-xs">
                          {r.ward}
                        </td>
                        <td className="py-2 pr-3">
                          {CATEGORY_LABELS[r.category]}
                        </td>
                        <td className="py-2">{deptNameById(r.department_id)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form
                onSubmit={saveRule}
                onChange={() => {setRuleMsg(null);setRuleErr(null);}}
                className="space-y-3 border-t border-border pt-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="edit-rule">Routing rule to edit</Label>
                  <Select
                    id="edit-rule"
                    value={ruleId}
                    onChange={(e) => {
                      const rule = catalog.rules.find(
                        (r) => r.id === e.target.value
                      );
                      setRuleId(rule?.id ?? "");
                      setRuleCity(rule?.city ?? "durgapur");
                      setRuleWard(rule?.ward ?? "");
                      setRuleCategory(rule?.category ?? "pothole");
                      setRuleDeptId(rule?.department_id ?? "");
                      setRuleMsg(null);
                      setRuleErr(null);
                    }}
                  >
                    <option value="">New routing rule</option>
                    {editorRules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {cityLabel(r.city)} / {r.ward} / {CATEGORY_LABELS[r.category]}
                      </option>
                    ))}
                  </Select>
                </div>
                {ruleMsg && <Alert variant="success">{ruleMsg}</Alert>}
                {ruleErr && (
                  <ApiErrorBanner error={ruleErr} context="Routing rule failed" />
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_2fr]">
                  <div className="space-y-1">
                    <Label htmlFor="rule-city">City</Label>
                    <Select
                      id="rule-city"
                      value={ruleCity}
                      onChange={(e) => {
                        setRuleCity(e.target.value as "durgapur" | "bardhaman");
                        setRuleWard("");
                      }}
                    >
                      <option value="durgapur">{CITY_LABELS.durgapur}</option>
                      <option value="bardhaman">{CITY_LABELS.bardhaman}</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rule-ward">Ward</Label>
                    <Select
                      id="rule-ward" required disabled={!wards.length}
                      value={validWard ? ruleWard : ""}
                      onChange={(e) => setRuleWard(e.target.value)}
                    >
                      <option value="" disabled>{wards.length ? "Choose a ward" : "No wards available"}</option>
                      {wards.map(ward => <option key={ward} value={ward}>{ward}</option>)}
                    </Select>
                    {ruleWard && !validWard && <p role="status" className="text-sm text-muted-foreground">
                      The saved ward is unavailable. Choose a configured ward before saving.
                    </p>}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rule-category">Category</Label>
                    <Select
                      id="rule-category"
                      value={ruleCategory}
                      onChange={(e) =>
                        setRuleCategory(
                          e.target.value as keyof typeof CATEGORY_LABELS
                        )
                      }
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rule-dept">Department</Label>
                    <Select
                      id="rule-dept"
                      value={
                        activeDepartments.some((d) => d.id === ruleDeptId)
                          ? ruleDeptId
                          : ""
                      }
                      onChange={(e) => setRuleDeptId(e.target.value)}
                    >
                      <option value="" disabled>
                        Choose an active department
                      </option>
                      {activeDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={!validWard || saving || schedRunning}>
                  Save routing rule
                </Button>
              </form>
            </CardContent>
          </Card>

          <div id="operations" hidden={section !== "operations"} className="motion-enter grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card id="assignment" className="min-w-0 scroll-mt-32">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Settings
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>Manual ticket assignment</CardTitle>
                </div>
                <CardDescription>
                  Assign unassigned tickets to an active department.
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
                    {!tickets.length && (
                      <option value="">No unassigned tickets</option>
                    )}
                    {tickets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.category && t.city && CATEGORY_LABELS[t.category]+" · "+cityLabel(t.city)+" · "+t.ward+" · "}{t.id.slice(0, 8)}…{t.id.slice(-4)} · {t.status} ·{" "}
                        {deptNameById(t.department_id)}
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
                    {selection.loading ? <p role="status">Loading original report…</p>
                      : selection.error ? <ApiErrorBanner error={selection.error} context="Could not load report" onRetry={selection.reload} />
                      : selection.detail && canAssign(selection.detail.ticket) ? (
                        <>
                          <p>Priority: {selection.detail.ticket.priority}</p>
                          <ReportSummary report={selection.detail.report} />
                          <ManualAssignForm
                            key={selectedTicket.id}
                            ticket={selection.detail.ticket}
                            departments={catalog.departments}
                            onBusy={setSaving}
                            onAssigned={queue.completed}
                          />
                        </>
                      ) : <p role="status">Assignment changed. Refresh the queue.</p>}
                  </>
                )}
              </CardContent>
            </Card>

            <Card id="escalation" className="min-w-0 scroll-mt-32">
              <CardHeader>
                <CardTitle>Manual escalation check</CardTitle>
                <CardDescription>
                  Run the scheduled deadline check now. The audit log records a manual run.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {schedErr && (
                  <ApiErrorBanner
                    error={schedErr}
                    context="Scheduler run failed"
                  />
                )}
                {schedResult && (
                  <Alert variant="success" title="Manual run completed">
                    <p>
                      Source: <strong>{schedResult.source}</strong> ·
                      Escalations created:{" "}
                      <strong>{schedResult.escalations_created}</strong>
                    </p>
                    <p className="mt-1 text-xs">
                      Run ID:{" "}
                      <CopyId id={schedResult.run_id} label="run ID" />
                    </p>
                  </Alert>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={runScheduler}
                  disabled={saving || schedRunning}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {schedRunning
                    ? "Running check…"
                    : "Run escalation check (manual)"}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}

export function AuthorityAdminClient() {
  return <AuthorityWorkspace role="admin" content={AdminContent} />;
}
