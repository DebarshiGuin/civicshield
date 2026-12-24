"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Filter,
  MapPin,
  MapPinOff,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { Category, type TicketStatus } from "@/lib/contracts";
import type { z } from "zod";
type HazardCategory = z.infer<typeof Category>;
import { findServiceAreaForPoint, visibleBounds } from "@/lib/ui/map";
import type { PublicHazard, ServiceArea } from "@/lib/contracts";
import { fetchPublicHazards, fetchServiceAreas } from "@/lib/ui/api";
import {
  CATEGORY_LABELS,
  CITY_LABELS,
  DEFAULT_CITY_CENTERS,
  STATUS_LABELS,
  STATUS_MARKER_COLORS,
  cityLabel,
  formatAreaLabel,
  formatUtc,
  shortId,
} from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";
import { getReportingAvailability } from "@/lib/ui/reporting";
import { writePreferredCity } from "@/lib/ui/theme";
import { useSession } from "@/lib/ui/use-session";
import { Navigation } from "@/components/navigation";
import {
  ApiErrorBanner,
  TicketStatusBadge,
  TimestampText,
} from "@/components/shared/status";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import type { MapBounds } from "@/components/public/public-map";

const DynamicPublicMap = dynamic(
  () => import("@/components/public/public-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-map-bg text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  }
);

type LocationState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "granted"; message: string }
  | { status: "denied" }
  | { status: "timeout" }
  | { status: "unavailable" }
  | { status: "outside" };

const DEFAULT_BBOX: Record<"durgapur" | "bardhaman", MapBounds> = {
  durgapur: [87.2, 23.45, 87.45, 23.62],
  bardhaman: [87.78, 23.16, 87.95, 23.3],
};

export function PublicMapApp() {
  const { identity, logout } = useSession();

  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [areasLoading, setAreasLoading] = useState(true);
  const [areasError, setAreasError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [city, setCity] = useState<"durgapur" | "bardhaman">("durgapur");
  const [category, setCategory] = useState<"" | HazardCategory>("");
  const [status, setStatus] = useState<"" | TicketStatus>("");

  const [center, setCenter] = useState<{ lat: number; lng: number }>({
    lat: DEFAULT_CITY_CENTERS.durgapur.lat,
    lng: DEFAULT_CITY_CENTERS.durgapur.lng,
  });
  const [zoom, setZoom] = useState(13);
  const [viewKey, setViewKey] = useState(0);
  const [userPosition, setUserPosition] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locationState, setLocationState] = useState<LocationState>({
    status: "idle",
  });
  const autoLocated = useRef(false);
  const locationRequest = useRef(0);

  const [viewport, setBbox] = useState<MapBounds>(DEFAULT_BBOX.durgapur);
  const [hazards, setHazards] = useState<PublicHazard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hazardsLoading, setHazardsLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hazardsError, setHazardsError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const debounceRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeArea = useMemo(
    () => serviceAreas.find((a) => a.slug === city) ?? null,
    [serviceAreas, city]
  );

  const bbox = useMemo(
    () => visibleBounds(viewport, activeArea?.bounds),
    [viewport, activeArea]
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

  // Persist selected city for smooth transition into report form / Google login.
  useEffect(() => {
    writePreferredCity(city);
  }, [city]);

  // Load configured public service areas once (and on manual retry).
  useEffect(() => {
    const controller = new AbortController();
    fetchServiceAreas(controller.signal)
      .then((res) => {
        if ("data" in res) {
          setServiceAreas(res.data);
          setAreasError(null);
          const defaultArea =
            res.data.find((a) => a.slug === "durgapur") ?? res.data[0];
          if (defaultArea && !autoLocated.current) {
            setCity(defaultArea.slug);
            setCenter({
              lat: defaultArea.center.latitude,
              lng: defaultArea.center.longitude,
            });
            setBbox(defaultArea.bounds);
            setViewKey((k) => k + 1);
          }
        } else {
          setAreasError(res.error);
        }
        setAreasLoading(false);
      })
      .catch(() => {
        // Request aborted on unmount.
      });
    return () => controller.abort();
  }, [reloadTick]);

  const requestLocation = useCallback((areas: ServiceArea[]) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationState({ status: "unavailable" });
      return;
    }
    const attempt = ++locationRequest.current;
    setLocationState({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (attempt !== locationRequest.current) return;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserPosition({ lat, lng });
        const matched = findServiceAreaForPoint(areas, lat, lng);
        if (matched) {
          setCity(matched.slug);
          setCenter({ lat, lng });
          setZoom(14);
          setViewKey((k) => k + 1);
          setLocationState({
            status: "granted",
            message: messages.map.locationGranted,
          });
        } else {
          setLocationState({ status: "outside" });
        }
      },
      (err) => {
        if (attempt !== locationRequest.current) return;
        if (err.code === (err.PERMISSION_DENIED ?? 1)) {
          setLocationState({ status: "denied" });
        } else if (err.code === (err.TIMEOUT ?? 3)) {
          setLocationState({ status: "timeout" });
        } else {
          setLocationState({ status: "unavailable" });
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  // Request browser location once on arrival after service areas settle.
  useEffect(() => {
    if (areasLoading || autoLocated.current) return;
    autoLocated.current = true;
    requestLocation(serviceAreas);
  }, [areasLoading, serviceAreas, requestLocation]);

  // Fetch public hazards for current city + bbox + filters with abort support.
  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (!bbox) {
      const timer = window.setTimeout(() => {
        setHazards([]);
        setHazardsError(null);
        setNextCursor(null);
        setHazardsLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    fetchPublicHazards(
      {
        city,
        bbox,
        category: category || undefined,
        status: status || undefined,
        limit: 100,
      },
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        if ("data" in res) {
          setHazards(res.data.items);
          setNextCursor(res.data.next_cursor);
          setHazardsError(null);
          setSelectedId((prev) =>
            prev && res.data.items.some((i) => i.id === prev) ? prev : null
          );
        } else {
          setHazardsError(res.error);
          setHazards([]);
          setNextCursor(null);
        }
        setHazardsLoading(false);
      })
      .catch(() => {
        // Aborted stale request.
      });

    return () => {
      controller.abort();
    };
  }, [city, bbox, category, status, reloadTick]);

  const handleBoundsChange = useCallback((next: MapBounds) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      setHazardsLoading(true);
      setBbox(next);
    }, 350);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function handleCityChange(nextCity: "durgapur" | "bardhaman") {
    locationRequest.current++;
    autoLocated.current = true;
    setLocationState({ status: "idle" });
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    setCity(nextCity);
    writePreferredCity(nextCity);
    setSelectedId(null);
    setHazardsLoading(true);
    const area = serviceAreas.find((a) => a.slug === nextCity);
    if (area) {
      setCenter({ lat: area.center.latitude, lng: area.center.longitude });
      setBbox(area.bounds);
    } else {
      const fallback = DEFAULT_CITY_CENTERS[nextCity];
      setCenter({ lat: fallback.lat, lng: fallback.lng });
      setBbox(DEFAULT_BBOX[nextCity]);
    }
    setZoom(13);
    setViewKey((k) => k + 1);
  }

  async function handleLoadMore() {
    const signal = abortRef.current?.signal;
    if (
      !bbox ||
      !nextCursor ||
      loadingMore ||
      hazardsLoading ||
      !signal ||
      signal.aborted
    ) {
      return;
    }
    setLoadingMore(true);
    try {
      const res = await fetchPublicHazards(
        {
          city,
          bbox,
          category: category || undefined,
          status: status || undefined,
          cursor: nextCursor,
          limit: 100,
        },
        signal
      );
      if (signal.aborted) return;
      if ("data" in res) {
        setHazards((prev) => {
          const seen = new Set(prev.map((h) => h.id));
          return [...prev, ...res.data.items.filter((h) => !seen.has(h.id))];
        });
        setNextCursor(res.data.next_cursor);
      } else {
        setHazardsError(res.error);
      }
    } catch {
      // ignore abort
    } finally {
      setLoadingMore(false);
    }
  }

  const selectedHazard = useMemo(
    () => hazards.find((h) => h.id === selectedId) ?? null,
    [hazards, selectedId]
  );

  const canShowReportCta = !identity || identity.role === "citizen";
  const reportHref =
    identity?.role === "citizen"
      ? `/citizen/report?city=${city}`
      : "/login?next=%2Fcitizen%2Freport";

  const locationMessage =
    locationState.status === "locating"
      ? messages.map.locating
      : locationState.status === "granted"
        ? locationState.message
        : locationState.status === "denied"
          ? messages.map.locationDenied
          : locationState.status === "timeout"
            ? messages.map.locationTimeout
            : locationState.status === "unavailable"
              ? messages.map.locationUnavailable
              : locationState.status === "outside"
                ? messages.map.outsideAreas
                : null;

  const hasFilters = Boolean(category || status);
  const currentCityName = formatAreaLabel(city, activeArea?.label);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <Navigation
        identity={identity}
        onLogout={logout}
        reportState={canShowReportCta ? reporting : undefined}
        selectedCity={city}
      />

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Map viewport */}
        <section
          aria-label="Civic hazard map"
          className="relative min-h-0 flex-1 bg-map-bg"
        >
          <DynamicPublicMap
            center={center}
            zoom={zoom}
            hazards={hazards}
            selectedId={selectedId}
            userPosition={userPosition}
            viewKey={viewKey}
            onSelect={(id) => {
              setSelectedId(id);
              setMobilePanelOpen(true);
            }}
            onBoundsChange={handleBoundsChange}
          />

          {/* Compact floating map toolbar on mobile & quick recenter on desktop */}
          <div className="pointer-events-none absolute left-14 right-3 top-3 z-[400] flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-border bg-surface/95 p-0.5 shadow-sm lg:hidden">
              <label htmlFor="mobile-city-select" className="sr-only">
                Select city
              </label>
              <Select
                id="mobile-city-select"
                value={city}
                onChange={(e) =>
                  handleCityChange(e.target.value as "durgapur" | "bardhaman")
                }
                className="h-8 border-0 bg-transparent px-2 py-0 text-xs font-medium"
              >
                <option value="durgapur">{CITY_LABELS.durgapur}</option>
                <option value="bardhaman">{CITY_LABELS.bardhaman}</option>
              </Select>
            </div>

            <div className="pointer-events-auto ml-auto flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => requestLocation(serviceAreas)}
                disabled={locationState.status === "locating"}
                className="bg-surface/95 shadow-sm"
                aria-label={messages.map.useMyLocation}
              >
                <Crosshair
                  className="h-3.5 w-3.5 text-primary"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {locationState.status === "locating"
                    ? messages.map.locating
                    : userPosition
                      ? messages.map.recenter
                      : messages.map.useMyLocation}
                </span>
              </Button>
            </div>
          </div>

          {/* Mobile thumb-accessible Report CTA & drawer toggle */}
          <div className="pointer-events-none absolute bottom-7 left-3 right-3 z-[400] flex items-center justify-between gap-2 lg:hidden">
            <Button
              variant="outline"
              size="default"
              onClick={() => setMobilePanelOpen((prev) => !prev)}
              className="pointer-events-auto bg-surface/95 shadow-sm"
              aria-expanded={mobilePanelOpen}
            >
              {mobilePanelOpen ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
              Hazards ({hazards.length})
            </Button>

            {canShowReportCta &&
              (reporting.canReport ? (
                <Link
                  href={reportHref}
                  onClick={() => writePreferredCity(city)}
                  className={buttonVariants({
                    size: "default",
                    className: "pointer-events-auto shadow-sm",
                  })}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {reporting.label}
                </Link>
              ) : (
                <Button
                  size="default"
                  disabled
                  title={reporting.reason ?? undefined}
                  className="pointer-events-auto shadow-sm"
                >
                  {reporting.label}
                </Button>
              ))}
          </div>
        </section>

        {/* Side panel (desktop) / collapsible bottom drawer (mobile) */}
        <aside
          aria-label="Published hazards panel"
          className={`${
            mobilePanelOpen ? "flex" : "hidden"
          } absolute inset-x-0 bottom-0 z-[500] max-h-[58dvh] flex-col overflow-hidden rounded-t-xl border-t border-border bg-surface shadow-lg lg:static lg:flex lg:h-full lg:max-h-none lg:w-[372px] lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none`}
        >
          {/* Panel header */}
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-heading">
                Public hazard map
              </h1>
              <p className="truncate text-[11px] text-muted-foreground">
                {currentCityName} · {hazards.length}{" "}
                {hazards.length === 1 ? "report" : "reports"} in view
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Toggle filters"
                aria-expanded={showFilters}
                title="Toggle filters"
                onClick={() => setShowFilters((p) => !p)}
              >
                <Filter className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Refresh hazards"
                title="Refresh hazards"
                onClick={() => {
                  setHazardsLoading(true);
                  setReloadTick((t) => t + 1);
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </Button>
              <button
                type="button"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted lg:hidden"
                aria-label="Collapse hazards panel"
                onClick={() => setMobilePanelOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable middle section for mobile comfort; sticky header & footer */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* Filters & city switch */}
            {showFilters && (
              <div className="space-y-2.5 border-b border-border bg-surface-muted px-4 py-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="filter-city"
                      className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
                    >
                      City
                    </label>
                    <Select
                      id="filter-city"
                      value={city}
                      onChange={(e) =>
                        handleCityChange(
                          e.target.value as "durgapur" | "bardhaman"
                        )
                      }
                      className="h-9 text-xs"
                    >
                      <option value="durgapur">{CITY_LABELS.durgapur}</option>
                      <option value="bardhaman">{CITY_LABELS.bardhaman}</option>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1">
                    <div className="space-y-1">
                      <label
                        htmlFor="filter-category"
                        className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
                      >
                        Category
                      </label>
                      <Select
                        id="filter-category"
                        value={category}
                        onChange={(e) => {
                          setHazardsLoading(true);
                          setCategory(e.target.value as "" | HazardCategory);
                        }}
                        className="h-9 text-xs"
                      >
                        <option value="">{messages.map.allCategories}</option>
                        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="filter-status"
                        className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
                      >
                        Status
                      </label>
                      <Select
                        id="filter-status"
                        value={status}
                        onChange={(e) => {
                          setHazardsLoading(true);
                          setStatus(e.target.value as "" | TicketStatus);
                        }}
                        className="h-9 text-xs"
                      >
                        <option value="">{messages.map.allStatuses}</option>
                        {Object.entries(STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                </div>

                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setHazardsLoading(true);
                      setCategory("");
                      setStatus("");
                    }}
                    className="cursor-pointer text-xs font-medium text-primary hover:underline"
                  >
                    Clear filters
                  </button>
                )}

                {locationMessage && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="rounded border border-border bg-surface px-2.5 py-1.5 text-[11px] text-muted-foreground"
                  >
                    {locationMessage}
                  </p>
                )}

                {reporting.status === "disabled" && reporting.reason && (
                  <Alert variant="warning" className="px-2.5 py-2 text-[11px]">
                    {reporting.reason}
                  </Alert>
                )}

                {reporting.status === "unavailable" && reporting.reason && (
                  <Alert variant="warning" className="px-2.5 py-2 text-[11px]">
                    {reporting.reason}
                  </Alert>
                )}

                {areasError && (
                  <ApiErrorBanner
                    error={areasError}
                    context={messages.map.serviceAreasError}
                    onRetry={() => {
                      setAreasLoading(true);
                      setReloadTick((t) => t + 1);
                    }}
                  />
                )}
              </div>
            )}

            {/* Selected hazard detail card */}
            {selectedHazard && (
              <div className="space-y-1.5 border-b border-primary/30 bg-selected-bg px-4 py-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <TicketStatusBadge status={selectedHazard.status} />
                    <p className="text-sm font-semibold text-heading">
                      {CATEGORY_LABELS[selectedHazard.category]}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close hazard detail"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                  <MapPin
                    className="h-3 w-3 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  {selectedHazard.latitude.toFixed(4)},{" "}
                  {selectedHazard.longitude.toFixed(4)} (generalized)
                </p>
                <p className="text-muted-foreground">
                  {cityLabel(selectedHazard.city)} · Ref:{" "}
                  <span className="font-mono">
                    {shortId(selectedHazard.id)}
                  </span>{" "}
                  · <TimestampText value={selectedHazard.created_at} />
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {formatUtc(selectedHazard.created_at)}
                </p>
              </div>
            )}

            {/* Synchronized public hazard list */}
            <div className="min-h-28 flex-1 px-4 py-3">
              {hazardsError ? (
                <ApiErrorBanner
                  error={hazardsError}
                  context="Could not load public hazards"
                  onRetry={() => {
                    setHazardsLoading(true);
                    setReloadTick((t) => t + 1);
                  }}
                />
              ) : hazardsLoading ? (
                <p
                  role="status"
                  className="py-8 text-center text-xs text-muted-foreground"
                >
                  {messages.map.loadingHazards}
                </p>
              ) : hazards.length === 0 ? (
                <div className="space-y-2 rounded-lg border border-dashed border-border bg-surface-muted px-4 py-8 text-center">
                  <MapPinOff
                    className="mx-auto h-5 w-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    {messages.map.noHazards}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {messages.map.noHazardsHint}
                  </p>
                  {hasFilters && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-1"
                      onClick={() => {
                        setHazardsLoading(true);
                        setCategory("");
                        setStatus("");
                      }}
                    >
                      Clear filters
                    </Button>
                  )}
                </div>
              ) : (
                <ul className="space-y-2" aria-label="Visible hazards">
                  {hazards.map((item) => {
                    const selected = item.id === selectedId;
                    const dot = STATUS_MARKER_COLORS[item.status].fill;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedId(item.id);
                            setCenter({
                              lat: item.latitude,
                              lng: item.longitude,
                            });
                            setViewKey((k) => k + 1);
                          }}
                          className={`w-full cursor-pointer rounded-md border px-3 py-2.5 text-left transition-colors ${
                            selected
                              ? "border-primary bg-selected-bg"
                              : "border-border bg-surface hover:bg-surface-muted"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: dot }}
                                aria-hidden="true"
                              />
                              {CATEGORY_LABELS[item.category]}
                            </span>
                            <TicketStatusBadge status={item.status} />
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span>{cityLabel(item.city)}</span>
                            <TimestampText value={item.created_at} />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {nextCursor && !hazardsError && (
                <div className="mt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleLoadMore}
                    disabled={loadingMore || hazardsLoading}
                  >
                    {loadingMore ? "Loading…" : messages.map.loadMore}
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Panel footer: desktop Report CTA + concise privacy/disclaimer */}
          <div className="space-y-2 border-t border-border bg-surface-muted px-4 py-3">
            {canShowReportCta &&
              (reporting.canReport ? (
                <Link
                  href={reportHref}
                  onClick={() => writePreferredCity(city)}
                  className={buttonVariants({
                    size: "default",
                    className: "hidden w-full lg:inline-flex",
                  })}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {reporting.label}
                </Link>
              ) : (
                <div className="hidden space-y-1.5 lg:block">
                  <Button
                    size="default"
                    disabled
                    className="w-full"
                    title={reporting.reason ?? undefined}
                  >
                    {reporting.label}
                  </Button>
                </div>
              ))}
            <p className="text-[10px] leading-snug text-muted-foreground">
              {messages.map.publicPrivacyNote}
            </p>
            <p className="text-[10px] leading-snug text-muted-foreground">
              {messages.app.disclaimerShort}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
