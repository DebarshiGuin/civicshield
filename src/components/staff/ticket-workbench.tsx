"use client";

import React, { useState } from "react";
import { CheckCircle, MessageSquarePlus, Play, UploadCloud } from "lucide-react";
import { Proof, Work, type Ticket, type TicketDetail } from "@/lib/contracts";
import { transitions } from "@/lib/contracts/permissions";
import { isOverdue } from "@/lib/ui/format";
import { postForm, postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import {
  ApiErrorBanner,
  CopyId,
  EscalationBadge,
  LoadingState,
  PriorityBadge,
  ReportStatusBadge,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { PhotoInput } from "@/components/shared/photo-input";
import {
  MediaPreviewButton,
  ReportSummary,
  TicketTimeline,
} from "@/components/shared/ticket-timeline";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-controls";

export type RepairDraft = {
  note?: string;
  file?: File | null;
  description?: string;
  mediaId?: string | null;
};

export function StaffTicketWorkbench({
  draft = {},
  editDraft,
  setBusy,
  ticket,
  detail,
  detailLoading = false,
  detailError,
  onUpdated,
}: {
  draft?: RepairDraft;
  editDraft: (patch: Partial<RepairDraft>) => void;
  setBusy: (value: boolean) => void;
  ticket: Ticket;
  detail: TicketDetail | null;
  detailLoading?: boolean;
  detailError: { code: string; message: string } | null;
  onUpdated: (message: string) => void;
}) {
  const { getRequestId: getWorkReqId, reset: resetWorkReqId } = useRequestId();
  const { getRequestId: getProofReqId, reset: resetProofReqId } = useRequestId();

  const {
    note: workNote = "",
    description: proofDescription = "",
    file: proofFile = null,
    mediaId: uploadedProofMediaId = null,
  } = draft;
  const [workError, setWorkError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [submittingWork, setSubmittingWork] = useState(false);

  const [preparing, setPreparing] = useState(false);
  const [proofFileError, setProofFileError] = useState<string | null>(null);
  const [proofError, setProofError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [submittingProof, setSubmittingProof] = useState(false);

  const canAck = (transitions.acknowledge.from as readonly string[]).includes(
    ticket.status
  );
  const canStart = (transitions.start.from as readonly string[]).includes(
    ticket.status
  );
  const canUpdate = (transitions.update.from as readonly string[]).includes(
    ticket.status
  );
  const canSubmitProof = (
    transitions.submitProof.from as readonly string[]
  ).includes(ticket.status);

  async function handleWorkAction(action: "acknowledge" | "start" | "update") {
    if (submittingWork || submittingProof || preparing) return;
    setWorkError(null);
    const sig = `work:${ticket.id}:${action}:${workNote.trim()}`;
    const parsed = Work.safeParse({
      request_id: getWorkReqId(sig),
      action,
      description: workNote.trim(),
    });
    if (!parsed.success) {
      setWorkError({
        code: "BAD_REQUEST",
        message: "Enter a work description (3–1000 characters).",
      });
      return;
    }
    setBusy(true);
    setSubmittingWork(true);
    const res = await postJson<Ticket>(`tickets/${ticket.id}/work`, parsed.data);
    setBusy(false);
    setSubmittingWork(false);
    if ("error" in res) {
      setWorkError(res.error);
      return;
    }
    resetWorkReqId();
    editDraft({note:""});
    onUpdated(`Updated ticket status to ${res.data.status.replaceAll("_", " ")}.`);
  }

  async function handleProofSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (preparing || submittingProof || submittingWork) return;
    setProofError(null);
    if (!proofFile) {
      setProofFileError(
        "Upload an after-repair photo (JPEG, PNG, or WebP)."
      );
      return;
    }
    if (!Proof.shape.description.safeParse(proofDescription).success) {
      setProofError({
        code: "BAD_REQUEST",
        message: "Provide a repair description (3–1000 characters).",
      });
      return;
    }
    setBusy(true);
    setSubmittingProof(true);
    try {
      let mediaId = uploadedProofMediaId;
      if (!mediaId) {
        const fd = new FormData();
        fd.append("purpose", "proof");
        fd.append("ticket_id", ticket.id);
        fd.append("file", proofFile);
        const up = await postForm("media", fd);
        if ("error" in up) {
          setProofError(up.error);
          return;
        }
        mediaId = up.data.id;
        editDraft({mediaId});
      }

      const sig = `proof:${ticket.id}:${mediaId}:${proofDescription.trim()}`;
      const parsed = Proof.safeParse({
        request_id: getProofReqId(sig),
        photo_id: mediaId,
        description: proofDescription.trim(),
      });
      if (!parsed.success) {
        setProofError({
          code: "BAD_REQUEST",
          message: parsed.error.issues[0]?.message ?? "Invalid proof payload.",
        });
        return;
      }

      const res = await postJson<Ticket>(
        `tickets/${ticket.id}/proof`,
        parsed.data
      );
      if ("error" in res) {
        setProofError(res.error);
        return;
      }
      resetProofReqId();
      editDraft({file:null,mediaId:null,description:""});
      onUpdated(
        "Repair proof submitted. Awaiting independent verifier review."
      );
    } finally {
      setBusy(false);
      setSubmittingProof(false);
    }
  }

  return (
    <Card className="motion-enter">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <TicketStatusBadge status={ticket.status} />
          <EscalationBadge escalated={ticket.escalated} />
          <PriorityBadge priority={ticket.priority} />
        </div>
        <CardTitle className="mt-1 flex flex-wrap items-center gap-2">
          <span>Ticket workbench</span>
          <CopyId id={ticket.id} label="ticket ID" />
        </CardTitle>
        <CardDescription>
          An independent verifier reviews the repair before closure.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              Acknowledgement due
            </dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <TimestampText value={ticket.ack_due_at} />
              {isOverdue(ticket.ack_due_at, ticket.acknowledged_at) && (
                <Badge variant="danger">{ticket.acknowledged_at ? "Acknowledged late" : "Overdue"}</Badge>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              Resolution due
            </dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <TimestampText value={ticket.resolve_due_at} />
              {isOverdue(ticket.resolve_due_at, ticket.closed_at) && (
                <Badge variant="danger">{ticket.closed_at ? "Closed late" : "Overdue"}</Badge>
              )}
            </dd>
          </div>
        </dl>

        {detail && (
          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-foreground">
              Original report &amp; location
            </h3>
            <ReportSummary report={detail.report} />
          </div>
        )}

        <div className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground">
            Update work
          </h3>
          {workError && (
            <ApiErrorBanner error={workError} context="Work update failed" />
          )}
          <div className="space-y-1">
            <Label htmlFor={`work-note-${ticket.id}`}>
              Action note / field update
            </Label>
            <Textarea
              id={`work-note-${ticket.id}`}
              placeholder="Document acknowledgement, start, or progress…"
              value={workNote}
              onChange={(e) => editDraft({note:e.target.value})}
              disabled={
                submittingWork ||
                submittingProof ||
                (!canAck && !canStart && !canUpdate)
              }
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={canAck ? "default" : "outline"}
              disabled={!canAck || preparing || submittingWork || submittingProof}
              onClick={() => handleWorkAction("acknowledge")}
            >
              <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Acknowledge
            </Button>
            <Button
              size="sm"
              variant={canStart ? "default" : "outline"}
              disabled={!canStart || preparing || submittingWork || submittingProof}
              onClick={() => handleWorkAction("start")}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Start work
            </Button>
            <Button
              size="sm"
              variant={canUpdate ? "default" : "outline"}
              disabled={!canUpdate || preparing || submittingWork || submittingProof}
              onClick={() => handleWorkAction("update")}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              Post update
            </Button>
          </div>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground">
            Submit repair proof
          </h3>
          {!canSubmitProof ? (
            <p className="text-xs text-muted-foreground">
              Proof submission is enabled only when status is{" "}
              <strong>In progress</strong>.
            </p>
          ) : (
            <form onSubmit={handleProofSubmit} className="space-y-4">
              {proofError && (
                <ApiErrorBanner
                  error={proofError}
                  context="Proof submission failed"
                />
              )}
              <PhotoInput
                id={`proof-photo-${ticket.id}`}
                label="After-repair photo (required)"
                file={proofFile}
                onProcessing={busy => {setPreparing(busy); setBusy(busy);}}
                error={proofFileError}
                disabled={submittingProof || submittingWork}
                onChange={(file, err) => {
                  setProofFileError(err);
                  if (err) return;
                  editDraft({file, mediaId:null});
                  setProofError(null);
                  resetProofReqId();
                }}
              />
              <div className="space-y-1">
                <Label htmlFor={`proof-desc-${ticket.id}`}>
                  Repair description
                </Label>
                <Textarea
                  id={`proof-desc-${ticket.id}`}
                  placeholder="Describe the completed repair work…"
                  value={proofDescription}
                  onChange={(e) => editDraft({description:e.target.value})}
                  disabled={submittingProof || submittingWork}
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={preparing || submittingProof || submittingWork}
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                {submittingProof
                  ? uploadedProofMediaId ? "Submitting proof…" : "Uploading proof…"
                  : "Upload & submit proof"}
              </Button>
            </form>
          )}
        </div>

        {detail && detail.proofs.length > 0 && (
          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-foreground">
              Proof history ({detail.proofs.length})
            </h3>
            <div className="space-y-2">
              {detail.proofs.map((proof) => (
                <div
                  key={proof.id}
                  className="space-y-1.5 border-t border-border py-3 text-xs first:border-t-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      Proof: <CopyId id={proof.id} label="proof ID" />
                    </span>
                    <ReportStatusBadge status={proof.status} />
                  </div>
                  <p className="text-sm text-foreground break-words">
                    {proof.description}
                  </p>
                  <MediaPreviewButton
                    mediaId={proof.media_id}
                    label="View submitted proof photo"
                  />
                  {proof.review_reason && (
                    <p className="rounded border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-[var(--warning-fg)]">
                      <span className="font-semibold">Verifier note:</span>{" "}
                      {proof.review_reason}
                    </p>
                  )}
                  <TimestampText
                    value={proof.created_at}
                    className="block text-muted-foreground"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground">
            Audit timeline
          </h3>
          {detailLoading ? (
            <LoadingState label="Loading ticket detail…" />
          ) : detailError ? (
            <ApiErrorBanner
              error={detailError}
              context="Detail timeline unavailable"
            />
          ) : detail ? (
            <TicketTimeline events={detail.events} />
          ) : (
            <p className="text-xs text-muted-foreground">
              Select a ticket to load its timeline.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
