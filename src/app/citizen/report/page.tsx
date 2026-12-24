"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  type ServiceArea,
} from "@/lib/contracts";
import { isPointInBounds } from "@/lib/ui/map";
import { CATEGORY_LABELS, DEFAULT_CITY_CENTERS } from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";
import { fetchServiceAreas, postForm, postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import { Workspace } from "@/components/shared/shell";
import { ApiErrorBanner, CopyId } from "@/components/shared/status";
import { PhotoInput } from "@/components/shared/photo-input";
import { LocationPicker } from "@/components/citizen/location-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

function ReportFormContent() {
  const { getRequestId, reset: resetRequestId } = useRequestId();

  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [areasError, setAreasError] = useState<{ code: string; message: string } | null>(null);

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadedPhotoId, setUploadedPhotoId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);
  const [submittedReport, setSubmittedReport] = useState<Report | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchServiceAreas(controller.signal)
      .then((res) => {
        if ("data" in res) {
          setServiceAreas(res.data);
          setAreasError(null);
        } else {
          setAreasError(res.error);
        }
      })
      .catch(() => {
        // aborted
      });
    return () => controller.abort();
  }, []);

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
      ward: "unmapped",
      category: "pothole",
      description: "",
      location: {
        latitude: DEFAULT_CITY_CENTERS.durgapur.lat,
        longitude: DEFAULT_CITY_CENTERS.durgapur.lng,
        source: "manual",
        accuracy_m: null,
      },
    },
  });

  const city = useWatch({ control, name: "city" });
  const location = useWatch({ control, name: "location" });

  const activeArea = useMemo(
    () => serviceAreas.find((a) => a.slug === city) ?? null,
    [serviceAreas, city]
  );

  const outsideArea = useMemo(() => {
    if (!activeArea || !Location.safeParse(location).success) return false;
    return !isPointInBounds(
      location.latitude,
      location.longitude,
      activeArea.bounds
    );
  }, [activeArea, location]);

  const areaDisabled = activeArea?.reporting_enabled === false;

  function handleCityChange(nextCity: "durgapur" | "bardhaman") {
    setLocating(false);
    setValue("city", nextCity, { shouldValidate: true });
    const area = serviceAreas.find((a) => a.slug === nextCity);
    const center = area
      ? { lat: area.center.latitude, lng: area.center.longitude }
      : DEFAULT_CITY_CENTERS[nextCity];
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
    if (locating || submitting || !activeArea) return;
    setSubmitError(null);
    setSubmittedReport(null);

    if (areaDisabled) {
      setSubmitError({
        code: "BAD_REQUEST",
        message: messages.report.areaDisabled,
      });
      return;
    }

    if (outsideArea) {
      setSubmitError({
        code: "BAD_REQUEST",
        message: messages.report.outsideServiceArea,
      });
      return;
    }

    if (!photo) {
      setPhotoError("Attach a hazard photo before submitting.");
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
        ward: "unmapped",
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
      setValue("description", "", { shouldValidate: false });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link
          href="/citizen"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to My reports
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-navy sm:text-2xl">
          Report a hazard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reports stay private until reviewed. Only verifier-approved hazards
          marked for publication appear on the public map with generalized
          coordinates.
        </p>
      </div>

      {areasError && (
        <ApiErrorBanner
          error={areasError}
          context="Could not verify service area coverage"
        />
      )}

      {areaDisabled && (
        <Alert variant="warning" title="Reporting unavailable">
          {messages.report.areaDisabled}
        </Alert>
      )}

      {outsideArea && (
        <Alert variant="warning" title="Location outside service area">
          {messages.report.outsideServiceArea}
        </Alert>
      )}

      {submittedReport && (
        <Alert variant="success" title="Report submitted">
          <p className="flex flex-wrap items-center gap-1.5">
            Reference: <CopyId id={submittedReport.id} label="report ID" /> ·
            Status: {submittedReport.status}.
          </p>
          <div className="mt-2">
            <Link href="/citizen" className="text-sm font-medium underline">
              View in My reports
            </Link>
          </div>
        </Alert>
      )}

      {submitError && (
        <ApiErrorBanner error={submitError} context="Report submission failed" />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Hazard details</CardTitle>
          <CardDescription>
            Provide a clear description, location pin, and photo. Retries reuse
            the same submission ID automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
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
                  <option value="durgapur">Durgapur</option>
                  <option value="bardhaman">Bardhaman (Burdwan)</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-category">Category</Label>
                <Select id="report-category" {...register("category")}>
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-ward">Ward reference</Label>
              <Input
                id="report-ward"
                readOnly
                maxLength={40}
                placeholder="unmapped"
                aria-invalid={Boolean(errors.ward)}
                aria-describedby={
                  errors.ward ? "ward-error ward-help" : "ward-help"
                }
                {...register("ward")}
              />
              <p id="ward-help" className="text-xs text-muted-foreground">
                {messages.report.wardNote}
              </p>
              {errors.ward && (
                <p id="ward-error" role="alert" className="text-xs text-danger">
                  {errors.ward.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-description">Description</Label>
              <Textarea
                id="report-description"
                placeholder="Describe the hazard clearly (3–1000 characters)…"
                aria-invalid={Boolean(errors.description)}
                aria-describedby={
                  errors.description ? "desc-error" : undefined
                }
                {...register("description")}
              />
              {errors.description && (
                <p id="desc-error" role="alert" className="text-xs text-danger">
                  {errors.description.message}
                </p>
              )}
            </div>

            <Controller
              control={control}
              name="location"
              render={({ field }) => (
                <LocationPicker
                  key={city}
                  locating={locating}
                  setLocating={setLocating}
                  city={city}
                  value={field.value}
                  onChange={field.onChange}
                  error={
                    errors.location
                      ? "Enter latitude from −90 to 90 and longitude from −180 to 180."
                      : undefined
                  }
                />
              )}
            />

            <PhotoInput
              key={submittedReport?.id ?? "draft"}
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
                href="/citizen"
                className={buttonVariants({ variant: "outline" })}
              >
                Cancel
              </Link>
              <Button
                type="submit"
                disabled={submitting || locating || !activeArea || areaDisabled || outsideArea}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {submitting ? "Submitting…" : "Submit report"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function CitizenReportPage() {
  return <Workspace role="citizen" content={ReportFormContent} />;
}
