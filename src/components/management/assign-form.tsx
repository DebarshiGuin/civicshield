"use client";

import React, { useState } from "react";
import { UserCheck } from "lucide-react";
import { Assign, type Catalog, type Ticket } from "@/lib/contracts";
import { transitions } from "@/lib/contracts/permissions";
import { PRIORITY_LABELS } from "@/lib/ui/format";
import { postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import { ApiErrorBanner } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

export function canAssign(ticket: Ticket) {
  return transitions.assign.from.some((status) => status === ticket.status);
}

export function canReassign(ticket: Ticket) {
  return (
    ticket.escalated &&
    ["assigned", "acknowledged", "in_progress"].includes(ticket.status)
  );
}

export function ManualAssignForm({
  reassign = false,
  ticket,
  departments,
  onAssigned,
}: {
  reassign?: boolean;
  ticket: Ticket;
  departments: Catalog["departments"];
  onAssigned: () => void;
}) {
  const activeDepts = departments.filter(
    (d) => d.active && d.id !== ticket.department_id
  );
  const { getRequestId, reset } = useRequestId();

  const [departmentId, setDepartmentId] = useState(activeDepts[0]?.id ?? "");
  const [priority, setPriority] = useState<"low" | "medium" | "high">(
    ticket.priority
  );
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );
  const [notice, setNotice] = useState<string | null>(null);

  if (!(reassign ? canReassign(ticket) : canAssign(ticket))) return null;
  if (!activeDepts.length) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        No other active departments available.
      </p>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const sig = `assign:${ticket.id}:${departmentId}:${priority}:${reason.trim()}`;
    const parsed = Assign.safeParse({
      request_id: getRequestId(sig),
      department_id: departmentId,
      priority,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message:
          parsed.error.issues[0]?.message ??
          "Select an active department, priority, and enter a reason (3+ chars).",
      });
      return;
    }
    setSubmitting(true);
    const res = await postJson<Ticket>(
      `tickets/${ticket.id}/assign`,
      parsed.data
    );
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    setNotice(`Assigned ticket to selected department (${res.data.status}).`);
    onAssigned();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <ApiErrorBanner error={error} context="Assignment failed" />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div className="space-y-1">
          <Label htmlFor={`assign-dept-${ticket.id}`}>Department</Label>
          <Select
            id={`assign-dept-${ticket.id}`}
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            disabled={activeDepts.length === 0 || submitting}
          >
            {!activeDepts.length && <option value="">No eligible departments</option>}
            {activeDepts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`assign-priority-${ticket.id}`}>Priority</Label>
          <Select
            id={`assign-priority-${ticket.id}`}
            value={priority}
            onChange={(e) =>
              setPriority(e.target.value as "low" | "medium" | "high")
            }
            disabled={submitting}
          >
            {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`assign-reason-${ticket.id}`}>
          Assignment reason (required)
        </Label>
        <Textarea
          id={`assign-reason-${ticket.id}`}
          placeholder="Document why this ticket is being assigned…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={submitting}
        />
      </div>
      <Button
        type="submit"
        size="sm"
        disabled={submitting || activeDepts.length === 0}
      >
        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {submitting
          ? "Assigning…"
          : reassign
            ? "Reassign ticket"
            : "Assign manually"}
      </Button>
    </form>
  );
}
