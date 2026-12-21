"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Send } from "lucide-react";
import {
  Category,
  City,
  CreateReport,
  Location,
  Reason,
  type Report,
} from "@/lib/contracts";
import {
  CATEGORY_LABELS,
  CITY_CENTERS,
  isPreviewParam,
  withPreview,
} from "@/lib/ui/format";
import { postForm, postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import { useSession } from "@/lib/ui/use-session";
import { AppShell, RoleGate } from "@/components/shared/shell";
import { ApiErrorBanner, CopyId, LoadingState } from "@/components/shared/status";
import { PhotoInput } from "@/components/shared/photo-input";
import { LocationPicker } from "@/components/citizen/location-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

const FormSchema = z.object({
  city: City,
  ward: z.string().trim().min(1, "Ward is required").max(40),
  category: Category,
  description: Reason,
  location: Location,
});

type ReportFormValues = z.infer<typeof FormSchema>;

const WARD_OPTIONS = [
  { value: "demo-1", label: "demo-1 (auto-routing configured)" },
  { value: "demo-2", label: "demo-2 (manual assignment fallback)" },
  { value: "other", label: "Other manual ward" },
];

function ReportFormContent() {
  const searchParams = useSearchParams();
  const preview = isPreviewParam(searchParams.get("preview"));
  const { identity, loading: sessionLoading, error: sessionError, refresh: refreshSession, logout } =
    useSession({ preview, previewRole: "citizen" });

  const { getRequestId, reset: resetRequestId } = useRequestId();

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadedPhotoId, setUploadedPhotoId] = useState<string | null>(null);
  const [customWard, setCustomWard] = useState("");
  const [selectedWardMode, setSelectedWardMode] = useState("demo-1");
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);
  const [submittedReport, setSubmittedReport] = useState<Report | null>(null);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      city: "durgapur",
      ward: "demo-1",
      category: "pothole",
      description: "",
      location: {
        latitude: CITY_CENTERS.durgapur.lat,
        longitude: CITY_CENTERS.durgapur.lng,
        source: "manual",
        accuracy_m: null,
      },
    },
  });

  const city = useWatch({ control, name: "city" });

  function handleCityChange(nextCity: "durgapur" | "bardhaman") {
    setValue("city", nextCity, { shouldValidate: true });
    const center = CITY_CENTERS[nextCity];
    setValue(
      "location",
      {
        latitude: center.lat,
        longitude: center.lng,
        source: "manual",
        accuracy_m: null,
      },
      { shouldValidate: true }
    );
  }

  async function onSubmit(values: ReportFormValues) {
    setSubmitError(null);
    setSubmittedReport(null);
    setPreviewNote(null);

    if (!photo) {
      setPhotoError("A synthetic hazard photo is required before submitting.");
      return;
    }

    const finalWard =
      selectedWardMode === "other" ? customWard.trim() : selectedWardMode;
    if (!finalWard) {
      setSubmitError({
        code: "BAD_REQUEST",
        message: "Please enter a ward identifier.",
      });
      return;
    }

    if (preview) {
      setPreviewNote(
        `Synthetic preview only: validated CreateReport payload for ${values.city}/${finalWard} (${values.category}). Nothing was uploaded or persisted.`
      );
      return;
    }

    setSubmitting(true);
    try {
      let photoId = uploadedPhotoId;
      if (!photoId) {
        const formData = new FormData();
        formData.append("purpose", "report");
        formData.append("ticket_id", "");
        formData.append("file", photo);
        const uploadRes = await postForm<{ id: string }>("media", formData);
        if ("error" in uploadRes) {
          setSubmitError(uploadRes.error);
          return;
        }
        photoId = uploadRes.data.id;
        setUploadedPhotoId(photoId);
      }

      const payloadWithoutId = {
        city: values.city,
        ward: finalWard,
        category: values.category,
        description: values.description.trim(),
        location: values.location,
        photo_id: photoId,
      };
      const requestId = getRequestId(JSON.stringify(payloadWithoutId));
      const parsed = CreateReport.safeParse({
        request_id: requestId,
        ...payloadWithoutId,
      });
      if (!parsed.success) {
        setSubmitError({
          code: "BAD_REQUEST",
          message: parsed.error.issues[0]?.message ?? "Invalid report payload.",
        });
        return;
      }

      const res = await postJson<Report>("reports", parsed.data);
      if ("error" in res) {
        setSubmitError(res.error);
        return;
      }

      setSubmittedReport(res.data);
      resetRequestId();
      setUploadedPhotoId(null);
      setPhoto(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell identity={identity} preview={preview} onLogout={logout}>
      <RoleGate
        identity={identity}
        loading={sessionLoading}
        error={sessionError}
        requiredRole="citizen"
        preview={preview}
        onRetry={refreshSession}
      >
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Link
                href={withPreview("/citizen", preview)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Citizen dashboard
              </Link>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                Submit a hazard report
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Use synthetic photos only — never upload personal data or real
                faces. Uploading sends multipart data to{" "}
                <code className="text-xs">/api/media</code> before creating the
                report via <code className="text-xs">/api/reports</code>.
              </p>
            </div>
          </div>

          {submittedReport && (
            <Alert variant="success" title="Report submitted">
              <p className="flex flex-wrap items-center gap-1.5">
                Reference UUID:{" "}
                <CopyId id={submittedReport.id} label="report reference" /> —
                Status: {submittedReport.status}.
              </p>
              <div className="mt-2">
                <Link
                  href={withPreview("/citizen", preview)}
                  className="text-sm font-medium underline"
                >
                  Return to My Reports
                </Link>
              </div>
            </Alert>
          )}

          {previewNote && (
            <Alert variant="info" title="Synthetic UI preview — no persistence">
              {previewNote}
            </Alert>
          )}

          {submitError && (
            <ApiErrorBanner error={submitError} context="Report submission failed" />
          )}

          <Card>
            <CardHeader>
              <CardTitle>Report details</CardTitle>
              <CardDescription>
                All fields are validated against the shared CreateReport Zod
                contract. Each submission attempt reuses its UUID{" "}
                <code className="text-xs">request_id</code> on retry.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="space-y-6"
                noValidate
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="report-city">City</Label>
                    <Select
                      id="report-city"
                      value={city}
                      onChange={(e) =>
                        handleCityChange(e.target.value as "durgapur" | "bardhaman")
                      }
                    >
                      <option value="durgapur">Durgapur (synthetic)</option>
                      <option value="bardhaman">Bardhaman (synthetic)</option>
                    </Select>
                    {errors.city && (
                      <p className="text-xs text-danger">{errors.city.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="report-category">Hazard category</Label>
                    <Select id="report-category" {...register("category")}>
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </Select>
                    {errors.category && (
                      <p className="text-xs text-danger">
                        {errors.category.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="report-ward">Ward (manual selection)</Label>
                    <Select
                      id="report-ward"
                      value={selectedWardMode}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedWardMode(val);
                        setValue(
                          "ward",
                          val === "other" ? customWard || "custom" : val,
                          { shouldValidate: true }
                        );
                      }}
                    >
                      {WARD_OPTIONS.map((w) => (
                        <option key={w.value} value={w.value}>
                          {w.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {selectedWardMode === "other" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="report-ward-custom">
                        Custom ward identifier
                      </Label>
                      <Input
                        id="report-ward-custom"
                        placeholder="e.g. demo-3"
                        maxLength={40}
                        value={customWard}
                        onChange={(e) => {
                          setCustomWard(e.target.value);
                          setValue("ward", e.target.value, {
                            shouldValidate: true,
                          });
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="report-description">Description</Label>
                  <Textarea
                    id="report-description"
                    placeholder="Describe the synthetic hazard clearly (minimum 3 characters)…"
                    aria-invalid={Boolean(errors.description)}
                    aria-describedby={
                      errors.description ? "desc-error" : undefined
                    }
                    {...register("description")}
                  />
                  {errors.description && (
                    <p id="desc-error" className="text-xs text-danger">
                      {errors.description.message}
                    </p>
                  )}
                </div>

                <Controller
                  control={control}
                  name="location"
                  render={({ field }) => (
                    <LocationPicker
                      city={city}
                      value={field.value}
                      onChange={field.onChange}
                      error={errors.location?.message}
                    />
                  )}
                />

                <PhotoInput
                  id="report-photo"
                  label="Hazard photo (required)"
                  file={photo}
                  error={photoError}
                  disabled={submitting}
                  onChange={(file, err) => {
                    setPhoto(file);
                    setPhotoError(err);
                    setUploadedPhotoId(null);
                    resetRequestId();
                  }}
                />

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
                  <Link
                    href={withPreview("/citizen", preview)}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Cancel
                  </Link>
                  <Button type="submit" disabled={submitting}>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {submitting ? "Uploading & submitting…" : "Submit report"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </RoleGate>
    </AppShell>
  );
}

export default function CitizenReportPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading report form…" />}>
      <ReportFormContent />
    </Suspense>
  );
}
