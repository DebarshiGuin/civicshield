"use client";

import React, { useState } from "react";
import { Check, Globe, X } from "lucide-react";
import {
  ProofReview,
  ReopenReview,
  type Report,
  type Ticket,
  type TicketDetail,
} from "@/lib/contracts";
import { PhotoReview } from "./photo-review";
import { Review, type Redactions, type PublicHazard } from "@/lib/contracts";
import { CATEGORY_LABELS, cityLabel } from "@/lib/ui/format";
import { postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import {
  ApiErrorBanner,
  CopyId,
  ReportStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { MediaPreviewButton } from "@/components/shared/ticket-timeline";
import { Button } from "@/components/ui/button";
import { Label, Textarea, Select } from "@/components/ui/form-controls";

export function ReportReviewItem({
  report,
  onReviewed,
}: {
  report: Report;
  onReviewed: (message: string) => void;
}) {
  const { getRequestId, reset } = useRequestId();
  const [reason, setReason] = useState("");
  const [category,setCategory]=useState(report.category);
  const [correctionReason,setCorrectionReason]=useState("");
  const [summary,setSummary]=useState("");
  const [precision,setPrecision]=useState<"generalised"|"exact"|"withheld">("generalised");
  const [photo,setPhoto]=useState<Redactions|null>(null);
  const [confirmed,confirm]=useState(false);
  const [publishPublic, setPublishPublic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );

  async function submitDecision(decision: "approve" | "reject") {
    setError(null);
    const shouldPublish = decision === "approve" ? publishPublic : false;
    if (submitting || (shouldPublish && photo && (!confirmed || !report.photo_id))) return;
    const correction=category!==report.category && decision==="approve" ? {category,reason:correctionReason}:undefined;
    const publication=shouldPublish ? {precision,summary,photo}:undefined;
    const signature = JSON.stringify({correction,publication})+ `report-review:${report.id}:${decision}:${shouldPublish}:${reason.trim()}`;
    const parsed = Review.safeParse({
      request_id: getRequestId(signature),
      decision,
      reason: reason.trim(),
      publish_public: shouldPublish, correction, publication,
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message:
          parsed.error.issues[0]?.message ??
          "A review reason (3–1000 characters) is required.",
      });
      return;
    }
    setSubmitting(true);
    const res = await postJson<{ report: Report; ticket: Ticket | null }>(
      `reports/${report.id}/review`,
      parsed.data
    );
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    setPublishPublic(false);
    onReviewed(
      res.data.ticket
        ? `Report approved and ticket ${res.data.ticket.id.slice(0, 8)} created${
            shouldPublish ? " (published)." : " (kept private)."
          }`
        : `Report ${res.data.report.status}. No ticket created.`
    );
  }

  return (
    <article className="space-y-4 p-4 sm:p-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <ReportStatusBadge status={report.status} />
          <h3 className="order-first text-base font-semibold text-heading">
            {CATEGORY_LABELS[report.category]}
          </h3>
          <span className="text-xs text-muted-foreground">
            {cityLabel(report.city)} · ward {report.ward}
          </span>
        </div>
        <p className="break-words text-sm leading-6 text-foreground">
          {report.description}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            Report: <CopyId id={report.id} label="report ID" />
          </span>
          <span className="font-mono">
            {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)} (
            {report.source}
            {report.accuracy_m !== null ? ` ±${report.accuracy_m}m` : ""})
          </span>
          <TimestampText value={report.created_at} />
        </div>
      </div>

      <MediaPreviewButton mediaId={report.photo_id} label="View report photo" />

      {report.status === "pending" && (
        <div className="space-y-3 border-t border-border pt-3">
          {error && (
            <ApiErrorBanner error={error} context="Report review failed" />
          )}
          <label className="grid gap-2 text-sm font-medium">Category for routing
            <Select value={category} disabled={submitting} onChange={e=>{confirm(false);setCategory(e.target.value as PublicHazard["category"]);}}>
              {Object.entries(CATEGORY_LABELS).filter(([key])=>key!=="other"||key===report.category).map(([key,label])=>
                <option value={key} key={key}>{label}</option>)}
            </Select>
          </label>
          {category!==report.category&&<label className="grid gap-2 text-sm">Why change the category?
            <Textarea required disabled={submitting} maxLength={1000} value={correctionReason} onChange={e=>setCorrectionReason(e.target.value)}/>
          </label>}
          <div className="space-y-1">
            <Label htmlFor={`review-reason-${report.id}`}>
              Review reason (required)
            </Label>
            <Textarea
              id={`review-reason-${report.id}`}
              placeholder="Explain why this report is approved or rejected…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 py-1 text-xs text-foreground">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-primary shrink-0"
              checked={publishPublic}
              disabled={submitting}
              onChange={(e) => {confirm(false);setPublishPublic(e.target.checked);}}
            />
            <span className="space-y-0.5">
              <span className="inline-flex items-center gap-1 font-medium">
                <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Publish to public map on approval
              </span>
              <span className="block text-muted-foreground">
                Review every public field first. Choose withheld for a shareable case without a marker.
              </span>
            </span>
          </label>

          {publishPublic&&<fieldset className="space-y-3 border-l-2 border-primary pl-3 text-sm" disabled={submitting}>
            <label className="grid gap-1">Public summary
              <Textarea maxLength={1000} value={summary} onChange={e=>{confirm(false);setSummary(e.target.value);}} placeholder="Describe the hazard without identifying anyone."/>
            </label>
            <label className="grid gap-1">Public location
              <Select value={precision} onChange={e=>{confirm(false);setPrecision(e.target.value as typeof precision);}}>
                <option value="generalised">Approximate area</option><option value="exact">Exact pin and ward</option>
                <option value="withheld">Withheld · no map pin</option>
              </Select>
            </label>
            <div className="space-y-1 bg-surface-muted p-3 [overflow-wrap:anywhere]">
              <strong>Public preview</strong>
              <p>{CATEGORY_LABELS[category]} · {cityLabel(report.city)}</p>
              <p>{precision==="withheld"?"Location withheld":precision==="exact"?
                [report.latitude,report.longitude].join(", ")+" · ward "+report.ward:
                "Approximate · "+[report.latitude,report.longitude].map(v=>Math.round(v*200)/200).join(", ")}</p>
              <p>{summary.trim()}</p>
              <p className="text-xs text-muted-foreground">Reference, status, dates and assigned department update after routing. Downloaded copies cannot be recalled.</p>
            </div>
            {report.photo_id && <PhotoReview id={report.photo_id} masks={photo} change={setPhoto} confirmed={confirmed} confirm={confirm}/>}
          </fieldset>}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={submitting || (publishPublic && !!photo && !confirmed)}
              onClick={() => submitDecision("approve")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve &amp; route
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitDecision("reject")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject report
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

export function ProofReviewForm({
  ticketId,
  canReview, published,
  proof,
  onReviewed,
}: {
  ticketId: string;
  canReview: boolean; published:boolean;
  proof: TicketDetail["proofs"][number];
  onReviewed: (message: string) => void;
}) {
  const { getRequestId, reset } = useRequestId();
  const [photo,setPhoto]=useState<Redactions|null>(null);
  const [confirmed,confirm]=useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );

  async function submitDecision(decision: "approve" | "reject") {
    setError(null);
    if (submitting || (decision === "approve" && published && photo && !confirmed)) return;
    const sig = JSON.stringify(published ? photo : null)+ `proof-review:${ticketId}:${proof.id}:${decision}:${reason.trim()}`;
    const parsed = ProofReview.safeParse({
      request_id: getRequestId(sig),
      proof_id: proof.id, repair_photo:decision==="approve" && published ? photo??undefined : undefined,
      decision,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message: "Review reason (3–1000 characters) is required.",
      });
      return;
    }
    setSubmitting(true);
    const res = await postJson<Ticket>(
      `tickets/${ticketId}/proof-review`,
      parsed.data
    );
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    onReviewed(
      `Proof ${decision === "approve" ? "accepted" : "rejected"}. Ticket status is now ${res.data.status.replaceAll("_", " ")}.`
    );
  }

  return (
    <div className="space-y-3 border-t border-border pt-3 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          Proof ID: <CopyId id={proof.id} label="proof ID" />
        </span>
        <ReportStatusBadge status={proof.status} />
      </div>
      <p className="text-sm text-foreground break-words">{proof.description}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MediaPreviewButton
          mediaId={proof.media_id}
          label="View after-repair photo"
        />
        <TimestampText
          value={proof.created_at}
          className="text-xs text-muted-foreground"
        />
      </div>
      {proof.review_reason && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Review note:</span>{" "}
          {proof.review_reason}
        </p>
      )}

      {canReview && proof.status === "pending" && (
        <div className="space-y-2 border-t border-border pt-3">
          {error && (
            <ApiErrorBanner error={error} context="Proof review failed" />
          )}
          {published && <fieldset disabled={submitting}>
            <legend className="sr-only">Public repair photo</legend>
            <PhotoReview id={proof.media_id} masks={photo} change={setPhoto} confirm={confirm} confirmed={confirmed}/>
          </fieldset>}
          <Label htmlFor={`proof-reason-${proof.id}`}>
            Independent proof review reason (required)
          </Label>
          <Textarea
            id={`proof-reason-${proof.id}`}
            placeholder="Record verification findings for this repair proof…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={submitting || (published && !!photo && !confirmed)}
              onClick={() => submitDecision("approve")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Accept proof &amp; close
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitDecision("reject")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject proof
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReopenReviewForm({
  ticketId,
  canReview,
  request,
  onReviewed,
}: {
  ticketId: string;
  canReview: boolean;
  request: TicketDetail["reopen_requests"][number];
  onReviewed: (message: string) => void;
}) {
  const { getRequestId, reset } = useRequestId();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );

  async function submitDecision(decision: "approve" | "reject") {
    setError(null);
    const sig = `reopen-review:${ticketId}:${request.id}:${decision}:${reason.trim()}`;
    const parsed = ReopenReview.safeParse({
      request_id: getRequestId(sig),
      reopen_id: request.id,
      decision,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError({
        code: "BAD_REQUEST",
        message: "Review reason (3–1000 characters) is required.",
      });
      return;
    }
    setSubmitting(true);
    const res = await postJson<Ticket>(
      `tickets/${ticketId}/reopen-review`,
      parsed.data
    );
    setSubmitting(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    reset();
    setReason("");
    onReviewed(
      `Reopen request ${decision === "approve" ? "approved" : "rejected"}. Ticket status is now ${res.data.status.replaceAll("_", " ")}.`
    );
  }

  return (
    <div className="space-y-3 border-t border-border pt-3 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          Reopen ID: <CopyId id={request.id} label="reopen ID" />
        </span>
        <ReportStatusBadge status={request.status} />
      </div>
      <p className="text-sm text-foreground break-words">{request.reason}</p>
      <TimestampText
        value={request.created_at}
        className="text-xs text-muted-foreground"
      />
      {request.review_reason && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Review note:</span>{" "}
          {request.review_reason}
        </p>
      )}

      {canReview && request.status === "pending" && (
        <div className="space-y-2 border-t border-border pt-3">
          {error && (
            <ApiErrorBanner error={error} context="Reopen review failed" />
          )}
          <Label htmlFor={`reopen-reason-${request.id}`}>
            Reopen decision reason (required)
          </Label>
          <Textarea
            id={`reopen-reason-${request.id}`}
            placeholder="Explain approval or rejection of this reopen request…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={submitting}
              onClick={() => submitDecision("approve")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve reopen
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitDecision("reject")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject reopen
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
