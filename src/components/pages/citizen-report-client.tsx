"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Send } from "lucide-react";
import {
  SubmissionCategory,
  City,
  CreateReport,
  Location,
  Reason,
  type Report,
  type ServiceArea,
} from "@/lib/contracts";
import { categoryGroups } from "@/lib/categories";
import { isPointInBounds } from "@/lib/ui/map";
import {
  CATEGORY_LABELS,
  CITY_LABELS,
  cityLabel,
} from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";
import { getReportingAvailability } from "@/lib/ui/reporting";
import { readPreferredCity, writePreferredCity } from "@/lib/ui/theme";
import { fetchServiceAreas, postForm, postJson } from "@/lib/ui/api";
import { useRequestId } from "@/lib/ui/request-id";
import { Workspace } from "@/components/shared/shell";
import {
  ApiErrorBanner,
  CopyId,
  LoadingState,
} from "@/components/shared/status";
import { HazardIcon } from "@/components/shared/hazard-icon";
import { PhotoInput } from "@/components/shared/photo-input";
import { LocationPicker } from "@/components/citizen/location-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

function Step({ number }: { number: number }) {
  return <span aria-hidden="true" className="mr-2 inline-grid size-6 place-items-center rounded-md border border-border bg-surface text-sm tabular-nums text-primary">{number}</span>;
}

const FormSchema = z.object({
  city: City,
  ward: z.string().trim().min(1, "Ward is required").max(40),
  category: z.union([SubmissionCategory, z.literal("")]).pipe(SubmissionCategory),
  description: Reason,
  location: Location,
});

type ReportFormValues = z.infer<typeof FormSchema>;

type FieldServerErrors = {
  city?: string;
  description?: string;
  location?: string;
  photo?: string;
};

function mapServerErrorToField(message: string): keyof FieldServerErrors | null {
  const lower = message.toLowerCase();
  if (lower.includes("photo") || lower.includes("image") || lower.includes("upload") || lower.includes("file") || lower.includes("mib")) {
    return "photo";
  }
  if (lower.includes("latitude") || lower.includes("longitude") || lower.includes("coordinate") || lower.includes("location") || lower.includes("outside") || lower.includes("boundary")) {
    return "location";
  }
  if (lower.includes("description")) {
    return "description";
  }
  if (lower.includes("city") || lower.includes("service area") || lower.includes("reporting is disabled")) {
    return "city";
  }
  return null;
}

function ReportFormContent() {
  const searchParams = useSearchParams();
  const { getRequestId, reset: resetRequestId } = useRequestId();
  const initializedCity = useRef(false);

  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [areasLoading, setAreasLoading] = useState(true);
  const [areasError, setAreasError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [areasTick, setAreasTick] = useState(0);

  const [preparing, setPreparing] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadedPhotoId, setUploadedPhotoId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldServerErrors>({});
  const [submittedReport, setSubmittedReport] = useState<Report | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [draft, setDraft] = useState(0);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (submittedReport || submitError) {
      feedback.current?.focus();
    }
  }, [submittedReport, submitError]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<z.input<typeof FormSchema>, unknown, ReportFormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      city: "durgapur",
      ward: "unmapped",
      category: "",
      description: "",
      location: {
        latitude: Number.NaN,
        longitude: Number.NaN,
        source: "manual",
        accuracy_m: null,
      },
    },
  });

  // Restore city context from URL (?city=bardhaman) or sessionStorage after Google sign-in.
  useEffect(() => {
    if (initializedCity.current) return;
    initializedCity.current = true;
    const rawParam = searchParams.get("city");
    const parsedParam = City.safeParse(rawParam);
    const preferred = parsedParam.success ? parsedParam.data : readPreferredCity();
    if (!preferred || preferred === "durgapur") return;
    setValue("city", preferred, { shouldValidate: false });
    setValue(
      "location",
      {
        latitude: Number.NaN,
        longitude: Number.NaN,
        source: "manual",
        accuracy_m: null,
      },
      { shouldValidate: false }
    );
  }, [searchParams, setValue]);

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
        setAreasLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAreasLoading(false);
          setAreasError({code:"UNAVAILABLE",message:messages.report.areasLoadFailed});
        }
      });
    return () => controller.abort();
  }, [areasTick]);

  const city = useWatch({ control, name: "city" });
  const category = useWatch({ control, name: "category" });
  const description = useWatch({ control, name: "description" });
  const location = useWatch({ control, name: "location" });

  const activeArea = useMemo(
    () => serviceAreas.find((a) => a.slug === city) ?? null,
    [serviceAreas, city]
  );

  const reporting = useMemo(
    () =>
      getReportingAvailability({
        city,
        activeArea,
        areasLoading,
        areasError,
      }),
    [city, activeArea, areasLoading, areasError]
  );

  const outsideArea = useMemo(() => {
    if (!activeArea || !Location.safeParse(location).success) return false;
    return !isPointInBounds(
      location.latitude,
      location.longitude,
      activeArea.bounds
    );
  }, [activeArea, location]);

  function handleCityChange(nextCity: "durgapur" | "bardhaman") {
    setLocating(false);
    setFieldErrors((prev) => ({ ...prev, city: undefined, location: undefined }));
    writePreferredCity(nextCity);
    setValue("city", nextCity, { shouldValidate: true });
    setValue(
      "location",
      {
        latitude: Number.NaN,
        longitude: Number.NaN,
        source: "manual",
        accuracy_m: null,
      },
      { shouldValidate: true }
    );
  }

  const pinSelected = Location.safeParse(location).success;
  const hasDraft = Boolean(category || description || photo || pinSelected || preparing);
  useEffect(() => {
    if (!hasDraft) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const follow = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest("a");
      if (!link || link.target === "_blank" || link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Leave this report? Your unfinished changes will be lost.")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", follow, true);
    };
  }, [hasDraft]);

  async function onSubmit(values: ReportFormValues) {
    if (preparing || locating || inFlight.current) return;
    if (!navigator.onLine) {
      setSubmitError({ code: "OFFLINE", message: "Keep this page open and retry when connected." });
      return;
    }
    setSubmitError(null);
    setFieldErrors({});
    setSubmittedReport(null);

    if (areasError) {
      setSubmitError({
        code: areasError.code,
        message: messages.report.areasLoadFailed,
      });
      return;
    }

    if (!activeArea) {
      setFieldErrors({ city: messages.map.reportingUnconfigured(cityLabel(values.city)) });
      return;
    }

    if (!activeArea.reporting_enabled) {
      setFieldErrors({ city: messages.report.areaDisabled(cityLabel(values.city)) });
      return;
    }

    if (outsideArea) {
      setFieldErrors({
        location: messages.report.outsideServiceArea(cityLabel(values.city)),
      });
      return;
    }

    if (!photo) {
      setPhotoError("Attach a hazard photo before submitting.");
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      let photoId = uploadedPhotoId;
      if (!photoId) {
        const formData = new FormData();
        formData.append("purpose", "report");
        formData.append("ticket_id", "");
        formData.append("file", photo);
        const uploadRes = await postForm("media", formData);
        if ("error" in uploadRes) {
          const target = mapServerErrorToField(uploadRes.error.message);
          if (target === "photo") {
            setPhotoError(uploadRes.error.message);
          } else {
            setSubmitError(uploadRes.error);
          }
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
        const firstMsg =
          parsed.error.issues[0]?.message ?? "Invalid report payload.";
        const target = mapServerErrorToField(firstMsg);
        if (target) {
          setFieldErrors({ [target]: firstMsg });
        } else {
          setSubmitError({ code: "BAD_REQUEST", message: firstMsg });
        }
        return;
      }

      const res = await postJson<Report>("reports", parsed.data);
      if ("error" in res) {
        // A polygon miss and a recently disabled city share BAD_REQUEST.
        // Refresh the flag without changing the draft, evidence or request ID.
        if (res.error.code === "BAD_REQUEST" && res.error.message.includes("enabled service area")) {
          setAreasLoading(true);
          setAreasTick(t => t + 1);
        }
        const target = mapServerErrorToField(res.error.message);
        if (target === "photo") {
          setPhotoError(res.error.message);
        } else if (target) {
          setFieldErrors({ [target]: res.error.message });
        }
        setSubmitError(res.error);
        return;
      }

      setSubmittedReport(res.data);
      setDraft(n => n+1);
      setLocating(false);
      setPhotoError(null);
      resetRequestId();
      setUploadedPhotoId(null);
      setPhoto(null);
      setValue("location", {latitude:Number.NaN,longitude:Number.NaN,source:"manual",accuracy_m:null});
      setValue("category", "");
      setValue("description", "", { shouldValidate: false });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const submitDisabled =
    !category || preparing || submitting || locating || !Location.safeParse(location).success || !reporting.canReport || outsideArea;
  const submitLabel = submitting
    ? uploadedPhotoId ? "Submitting…" : "Uploading photo…"
    : reporting.canReport
      ? "Submit report"
      : reporting.label;

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      <div>
        <Link
          href="/citizen"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to My reports
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-heading sm:text-2xl">
          Report a hazard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mark the hazard itself. A verifier will check the location, description and photo before routing.
        </p>
      </div>

      {areasError && (
        <ApiErrorBanner
          error={areasError}
          context="Could not verify service area coverage"
          onRetry={() => {
            setAreasLoading(true);
            setAreasTick((t) => t + 1);
          }}
        />
      )}

      {(reporting.status === "disabled" || reporting.status === "unavailable") &&
        reporting.reason && (
          <Alert variant="warning" title={reporting.label}>
            {reporting.reason}
          </Alert>
        )}

      {(submittedReport || submitError) && (
        <div ref={feedback} tabIndex={-1} className="scroll-mt-20">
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
            <ApiErrorBanner
              error={submitError}
              context="Report submission failed"
            />
          )}
        </div>
      )}

      {/* The locked form is inert during submission. Keep progress audible. */}
      <span className="sr-only" role="status">{submitting ? submitLabel : ""}</span>
      <form
        onSubmit={event => handleSubmit(onSubmit)(event)}
        aria-busy={submitting}
        noValidate
      >
        <fieldset disabled={submitting} inert={submitting} className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader>
            <CardTitle><Step number={1} />Hazard details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="report-city">City</Label>
                <Select
                  id="report-city"
                  value={city}
                  aria-invalid={Boolean(fieldErrors.city)}
                  aria-describedby={
                    fieldErrors.city ? "report-city-error" : undefined
                  }
                  onChange={(e) =>
                    handleCityChange(e.target.value as "durgapur" | "bardhaman")
                  }
                >
                  <option value="durgapur">{CITY_LABELS.durgapur}</option>
                  <option value="bardhaman">{CITY_LABELS.bardhaman}</option>
                </Select>
                {fieldErrors.city && (
                  <p
                    id="report-city-error"
                    role="alert"
                    className="text-xs text-danger"
                  >
                    {fieldErrors.city}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-category">Category</Label>
                <Select id="report-category" required aria-invalid={!!errors.category} {...register("category")}>
                  <option value="" disabled>Choose a category</option>
                  {Object.entries(categoryGroups).map(([group,keys])=>
                    <optgroup key={group} label={group}>{keys.map(k=>
                      <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}</optgroup>)}
                </Select>
                {errors.category && <p role="alert" className="text-sm text-danger">Choose the type of hazard.</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <Label htmlFor="report-description">Description</Label>
                <span className="text-xs tabular-nums text-muted-foreground">{description.length} / 1000</span>
              </div>
              <Textarea
                id="report-description"
                rows={5}
                maxLength={1000}
                placeholder="What happened? Include a nearby landmark and any safety concerns."
                aria-invalid={Boolean(
                  errors.description || fieldErrors.description
                )}
                aria-describedby={
                  errors.description || fieldErrors.description
                    ? "desc-error"
                    : undefined
                }
                {...register("description", {
                  onChange: () => {
                    if (fieldErrors.description) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        description: undefined,
                      }));
                    }
                  },
                })}
              />
              {(errors.description || fieldErrors.description) && (
                <p id="desc-error" role="alert" className="text-xs text-danger">
                  {errors.description?.message ?? fieldErrors.description}
                </p>
              )}
            </div>

          </CardContent>
        </Card>

        <Card className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <CardHeader><CardTitle><Step number={2} />Confirm location</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Controller
              control={control}
              name="location"
              render={({ field }) => (
                <LocationPicker
                  key={city + draft}
                  locating={locating}
                  setLocating={setLocating}
                  city={city}
                  value={field.value}
                  onChange={(next) => {
                    if (inFlight.current) return;
                    if (fieldErrors.location) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        location: undefined,
                      }));
                    }
                    field.onChange(next);
                  }}
                  coverageWarning={
                    outsideArea
                      ? messages.report.outsideServiceArea(cityLabel(city))
                      : null
                  }
                  error={
                    errors.location
                      ? "Enter latitude from −90 to 90 and longitude from −180 to 180."
                      : fieldErrors.location
                  }
                />
              )}
            />

            <p className="border-t border-border pt-3 text-sm text-muted-foreground">{messages.report.wardNote}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle><Step number={3} />Photo evidence</CardTitle></CardHeader>
          <CardContent>
            <PhotoInput
              id="report-photo"
              label="Hazard photo (required)"
              file={photo}
              onProcessing={setPreparing}
              error={photoError}
              disabled={submitting}
              onChange={(file, err) => {
                if (inFlight.current) return;
                setPhotoError(err);
                if (err) return;
                setPhoto(file);
                setUploadedPhotoId(null);
                resetRequestId();
              }}
            />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle><Step number={4} />Review before submitting</CardTitle></CardHeader>
          <CardContent className="grid gap-x-6 gap-y-2 text-sm lg:grid-cols-2">
            <p className="flex items-center gap-2 font-semibold">
              {category ? <><HazardIcon category={category} />{CATEGORY_LABELS[category]}</> : "Choose a category"} · {cityLabel(city)}
            </p>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {description.trim() || "Describe the hazard in at least 3 characters."}
            </p>
            <p className="text-muted-foreground" role="status">
              {pinSelected ? "Pin selected · " + location.latitude.toFixed(5) + ", " + location.longitude.toFixed(5)
                : "Select a pin, enter coordinates or use GPS."}
            </p>
            <p className="col-span-full border-t border-border pt-3 text-sm leading-6">
              This pilot is not an emergency service. A verifier may publish a summary, the exact or approximate hazard location and reviewed photos. Your account and original files stay private. Avoid personal details in the description.
            </p>
            <p role="status">{submitting ? submitLabel : preparing ? "Preparing image…" : photo ? "Photo ready for upload" : "Attach a photo of the hazard."}</p>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4 lg:col-span-2">
          <Link
            href="/citizen"
            className={buttonVariants({ variant: "outline" })}
          >
            Cancel
          </Link>
          <Button
            type="submit"
            disabled={submitDisabled}
            title={
              !reporting.canReport
                ? reporting.reason ?? undefined
                : outsideArea
                  ? messages.report.outsideServiceArea(cityLabel(city))
                  : undefined
            }
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {submitLabel}
          </Button>
        </div>
        </fieldset>
        <span role="status" className="sr-only">{submitting ? submitLabel : ""}</span>
      </form>
    </div>
  );
}

export function CitizenReportClient() {
  return (
    <Suspense fallback={<LoadingState label="Loading report form…" />}>
      <Workspace role="citizen" content={ReportFormContent} />
    </Suspense>
  );
}
