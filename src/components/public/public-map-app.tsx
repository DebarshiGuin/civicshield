"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Building2,
  ChevronUp,
  Crosshair,
  LoaderCircle,
  LocateFixed,
  LockKeyhole,
  MapPinned,
  SlidersHorizontal, Maximize, Minimize,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { isPointInBounds, findServiceAreaForPoint, visibleBounds } from "@/lib/ui/map";
import type { PublicHazard, ServiceArea, TicketStatus } from "@/lib/contracts";
import { fetchPublicHazards, fetchServiceAreas } from "@/lib/ui/api";
import {
  CATEGORY_LABELS,
  CITY_LABELS,
  DEFAULT_CITY_CENTERS,
  STATUS_LABELS,
  STATUS_MARKER_COLORS,
  formatAreaLabel,
} from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { messages } from "@/lib/ui/messages";
import { getReportingAvailability } from "@/lib/ui/reporting";
import { readPreferredCity, writePreferredCity } from "@/lib/ui/theme";
import { useSession } from "@/lib/ui/use-session";
import { Navigation } from "@/components/navigation";
import { ApiErrorBanner } from "@/components/shared/status";
import { usePublicationVisibility } from "./use-publication-visibility";
import { HazardDetail, HazardList } from "@/components/public/hazard-list";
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

type HazardCategory = PublicHazard["category"];
const wideScreen = "(min-width: 64rem)";

function CitySelect({
  city,
  onChange,
  mobile = false,
}: {
  city: ServiceArea["slug"];
  onChange: (city: ServiceArea["slug"]) => void;
  mobile?: boolean;
}) {
  return (
    <div className="relative">
      <Building2 aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
      <Select
        id={mobile ? "mobile-city-select" : "filter-city"}
        aria-label={mobile ? "Select city" : "City"}
        value={city}
        onChange={(event) => onChange(event.currentTarget.value as ServiceArea["slug"])}
        className="pl-9 font-medium"
      >
        {Object.entries(CITY_LABELS).map(([slug, label]) => (
          <option key={slug} value={slug}>{label}</option>
        ))}
      </Select>
    </div>
  );
}

export function PublicMapApp() {
  const { identity, loading: sessionLoading, logout, logoutError } = useSession();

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
  const cancelLocation = useCallback(() => { locationRequest.current += 1; }, []);

  const [viewport, setBbox] = useState<MapBounds | null>(null);
  const [hazards, setHazards] = useState<PublicHazard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hazardsLoading, setHazardsLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hazardsError, setHazardsError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [moreError, setMoreError] = useState<typeof hazardsError>(null);
  const [searchPin, setSearchPin] = useState<typeof userPosition>(null);
  const [suspended, setSuspended] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [tilesFailed, setTilesFailed] = useState(false);
  const [tileAttempt, setTileAttempt] = useState(0);
  const [expanded,setExpanded]=useState(false);
  const [placeError,setPlaceError]=useState("");
  const [mapRevision,searchHere]=useState(0);
  useEffect(()=>{
    if(!expanded)return;
    function escape(e:KeyboardEvent){if(e.key==="Escape")setExpanded(false);}
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[expanded]);
  const savedCity=useRef(false);
  const restoredFilters = useRef(false);
  useEffect(() => {
    if (!restoredFilters.current) return;
    try {
      sessionStorage.setItem("civicshield.map.filters", category + ":" + status);
    } catch { /* Preferences are optional. */ }
  }, [category, status]);

  const drawer = useRef<HTMLDialogElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement | SVGElement | null>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const scrollRegion = useRef<HTMLDivElement>(null);

  const debounceRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const clearResults = useCallback(() => {
    abortRef.current?.abort();
    setHazards([]);
    setNextCursor(null);
    setHazardsError(null);
    setMoreError(null);
    setLoadingMore(false);
    setHazardsLoading(true);
  }, []);

  usePublicationVisibility((hidden) => {
    clearResults();
    setSuspended(hidden);
    if (!hidden) {
      setAreasLoading(true);
      setReloadTick((n) => n + 1);
    }
  });

  const activeArea = useMemo(
    () => serviceAreas.find((a) => a.slug === city) ?? null,
    [serviceAreas, city]
  );

  const bbox = useMemo(
    () => viewport && visibleBounds(viewport, activeArea?.bounds),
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

  // Load configured public service areas once (and on manual retry).
  useEffect(() => {
    if (suspended) return;
    const controller = new AbortController();
    fetchServiceAreas(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if ("data" in res) {
          if (!restoredFilters.current) {
            restoredFilters.current = true;
            try {
              const [kind, state] = (sessionStorage.getItem("civicshield.map.filters") ?? "").split(":");
              if (Object.hasOwn(CATEGORY_LABELS, kind)) setCategory(kind as HazardCategory);
              if (Object.hasOwn(STATUS_LABELS, state)) setStatus(state as TicketStatus);
            } catch { /* Storage may be unavailable. */ }
          }
          setServiceAreas(res.data);
          setAreasError(null);
          savedCity.current=!!readPreferredCity();
          const defaultArea =
            res.data.find((a) => a.slug === readPreferredCity()) ?? res.data[0];
          if (defaultArea && !autoLocated.current) {
            setCity(defaultArea.slug);
            setZoom(savedZoom(defaultArea.slug));
            let restored={lat:defaultArea.center.latitude,lng:defaultArea.center.longitude};
            try {
              const [lat,lng]=JSON.parse(sessionStorage.getItem("civicshield.region."+defaultArea.slug)??"[]");
              if(Number.isFinite(lat)&&Number.isFinite(lng)&&isPointInBounds(lat,lng,defaultArea.bounds))
                restored={lat,lng};
            } catch { /* Malformed or blocked storage falls back to the city. */ }
            setCenter(restored);
            setViewKey((k) => k + 1);
          }
        } else {
          setAreasError(res.error);
        }
        setAreasLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAreasError({code:"UNAVAILABLE", message:"Could not check service areas."});
        setAreasLoading(false);
      });
    return () => controller.abort();
  }, [reloadTick, suspended]);

  const requestLocation = useCallback((areas: ServiceArea[]) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationState({ status: "unavailable" });
      return;
    }
    const attempt = ++locationRequest.current;
    setLocationState({ status: "locating" });
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (attempt !== locationRequest.current) return;
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setUserPosition({ lat, lng });
          const matched = findServiceAreaForPoint(areas, lat, lng);
          if (matched) {
            if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
            setBbox(null);
            clearResults();
            setSelectedId(null);
            setSearchPin(null);
            writePreferredCity(matched.slug);
            setCity(matched.slug);
            setCenter({ lat, lng });
            setZoom(14);
            setViewKey((k) => k + 1);
            setLocationState({
              status: "granted",
              message: messages.map.locationGranted + " ±" + Math.ceil(pos.coords.accuracy) + " m",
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
    } catch {
      setLocationState({ status: "unavailable" });
    }
  }, [clearResults]);

  // Request browser location once on arrival after service areas settle.
  useEffect(() => {
    if (areasLoading || areasError || !serviceAreas.length || autoLocated.current) return;
    autoLocated.current = true;
    if(!savedCity.current) requestLocation(serviceAreas);
  }, [areasLoading, areasError, serviceAreas, requestLocation]);

  // Fetch public hazards for current city + bbox + filters with abort support.
  useEffect(() => {
    // A default city envelope can exceed the actual viewport. Query only
    // when Leaflet has supplied the bounds for the current view.
    if (areasLoading || suspended) return;
    if (viewport && !bbox) {
      const timer = window.setTimeout(() => {
        clearResults();
        setSelectedId(null);
        setHazardsLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    if (!bbox) return;
    const controller = new AbortController();
    abortRef.current = controller;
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
          // A selection beyond page one needs its own scope and publication check.
          setSelectedId((prev) =>
            prev && (res.data.next_cursor || res.data.items.some((i) => i.id === prev)) ? prev : null
          );
        } else {
          setHazardsError(res.error);
          setSelectedId(null);
          setHazards([]);
          setNextCursor(null);
        }
        setMoreError(null);
        setLoadingMore(false);
        setHazardsLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        clearResults();
        setSelectedId(null);
        setHazardsError({code:"UNAVAILABLE", message:"Could not load this area."});
        setHazardsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [city, bbox, viewport, areasLoading, reporting.status, category, status, reloadTick, mapRevision, suspended, clearResults]);

  // Only save a coarse area (roughly a kilometre), never device coordinates.
  useEffect(()=>{
    if(!viewport||!activeArea||areasLoading||userPosition)return;
    const [w,s,e,n]=viewport;
    const lat=Math.round((s+n)*50)/100, lng=Math.round((w+e)*50)/100;
    if(!isPointInBounds(lat,lng,activeArea.bounds))return;
    try { sessionStorage.setItem("civicshield.region."+city,JSON.stringify([lat,lng])); }
    catch { /* The map also works without storage. */ }
  },[viewport,activeArea,areasLoading,city,userPosition]);

  const handleBoundsChange = useCallback((next: MapBounds, level: number) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    setZoom(level);
    debounceRef.current = window.setTimeout(() => {
      setHazardsLoading(true);
      setBbox(next);
      if (activeArea && !areasLoading) {
        try { sessionStorage.setItem("civicshield.zoom."+city, String(level)); }
        catch { /* Map interaction does not require storage. */ }
      }
    }, 350);
  }, [city,activeArea,areasLoading]);

  useEffect(() => {
    return () => {
      cancelLocation();
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [cancelLocation]);

  function handleCityChange(nextCity: "durgapur" | "bardhaman") {
    cancelLocation();
    autoLocated.current = true;
    setLocationState({ status: "idle" });
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    clearResults();
    setCity(nextCity);
    setUserPosition(null);
    setSearchPin(null);
    setPlaceError("");
    if (city !== nextCity) {
      writePreferredCity(nextCity);
      setSelectedId(null);
    }
    setBbox(null);
    const area = serviceAreas.find((a) => a.slug === nextCity);
    if (area) {
      setCenter({ lat: area.center.latitude, lng: area.center.longitude });
    } else {
      const fallback = DEFAULT_CITY_CENTERS[nextCity];
      setCenter({ lat: fallback.lat, lng: fallback.lng });
    }
    setZoom(nextCity === city ? 13 : savedZoom(nextCity));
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
    setMoreError(null);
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
          const merged = new Map(prev.map((item) => [item.id, item]));
          for (const item of res.data.items) merged.set(item.id, item);
          return Array.from(merged.values());
        });
        setNextCursor(res.data.next_cursor);
      } else if (["FORBIDDEN", "UNAUTHENTICATED"].includes(res.error.code)) {
        clearResults();
        setSelectedId(null);
        setHazardsError(res.error);
        setHazardsLoading(false);
      } else {
        setMoreError(res.error);
      }
    } catch {
      if (!signal.aborted) setMoreError({code:"UNAVAILABLE", message:"Try this page again."});
    } finally {
      if (!signal.aborted) setLoadingMore(false);
    }
  }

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

  function openMobilePanel() {
    if (window.matchMedia(wideScreen).matches) return;
    const trigger = document.activeElement;
    drawerTrigger.current =
      trigger instanceof SVGElement ? trigger : drawerButton.current;
    setMobilePanelOpen(true);
  }

  useLayoutEffect(() => {
    if (!mobilePanelOpen) {
      const trigger = drawerTrigger.current;
      if (trigger) {
        (trigger.isConnected ? trigger : drawerButton.current)?.focus({ preventScroll: true });
        drawerTrigger.current = null;
      }
      return;
    }
    const sheet = drawer.current;
    if (!sheet) return;
    const desktop = window.matchMedia(wideScreen);
    const resize = () => { if (desktop.matches) setMobilePanelOpen(false); };
    sheet.showModal();
    sheet.querySelector<HTMLButtonElement>("[data-dismiss]")?.focus();
    desktop.addEventListener("change", resize);
    return () => {
      desktop.removeEventListener("change", resize);
      sheet.close();
    };
  }, [mobilePanelOpen]);

  function refresh() {
    clearResults();
    setAreasLoading(true);
    setReloadTick((t) => t + 1);
  }

  function resetFilters() {
    clearResults();
    setSelectedId(null);
    setCategory("");
    setStatus("");
  }

  const reportAction = sessionLoading ? <span className="block h-11 rounded-md bg-muted" /> : canShowReportCta && (
    reporting.canReport ? (
      <Link
        href={reportHref}
        onClick={() => writePreferredCity(city)}
        className={cn(buttonVariants(), "w-full px-2 max-sm:gap-1.5")}
      >
        <Plus className="size-4" aria-hidden="true" />
        {reporting.label}
      </Link>
    ) : (
      <Button className="w-full px-2 max-sm:text-[13px]" title={reporting.reason ?? undefined} disabled>
        {reporting.label}
      </Button>
    )
  );

  const panel = (
    <aside
      aria-label="Published hazards panel"
      className="flex h-full w-full min-w-0 flex-col bg-surface text-foreground"
    >
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-4 py-3 lg:px-5">
        <h1 className="mr-auto text-lg font-semibold tracking-tight text-heading">Public hazards</h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle filters"
          aria-expanded={showFilters}
          aria-controls="hazard-filters"
          title={showFilters ? "Hide filters" : "Show filters"}
          className={hasFilters ? "bg-selected-bg text-primary" : undefined}
          onClick={() => setShowFilters((value) => !value)}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh hazards"
          title="Refresh hazards"
          disabled={areasLoading}
          onClick={refresh}
        >
          <RefreshCw className={areasLoading ? "size-4 animate-spin" : "size-4"} aria-hidden="true" />
        </Button>
        {mobilePanelOpen && (
          <Button
            data-dismiss
            variant="ghost"
            size="icon"
            aria-label="Collapse hazards panel"
            onClick={() => setMobilePanelOpen(false)}
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        )}
      </div>
      <div ref={scrollRegion} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain [&>*]:shrink-0">
        {selectedId && !hazardsLoading && !hazardsError && bbox && (
          <HazardDetail
            key={selectedId}
            id={selectedId}
            inScope={(record) =>
              record.city === city && (!category || category === record.category) &&
              (!status || status === record.status) &&
              record.latitude !== null && record.longitude !== null &&
              isPointInBounds(record.latitude, record.longitude, bbox)
            }
            onClose={() => setSelectedId(null)}
            onWithdrawn={() => {
              setHazards((items) => items.filter((item) => item.id !== selectedId));
              setSelectedId(null);
            }}
          />
        )}
        <div className="space-y-4 border-b border-border p-4 lg:p-5">
          <CitySelect city={city} onChange={handleCityChange} />
          <div id="hazard-filters" className="map-reveal" hidden={!showFilters}>
            <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-3">
              <div className="min-w-0 space-y-2">
                <label htmlFor="filter-category" className="block text-xs font-medium text-muted-foreground">Category</label>
                <Select
                  id="filter-category"
                  value={category}
                  className="text-[13px]"
                  onChange={(event) => {
                    clearResults();
                    setSelectedId(null);
                    setCategory(event.target.value as "" | HazardCategory);
                  }}
                >
                  <option value="">{messages.map.allCategories}</option>
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </div>
              <div className="min-w-0 space-y-2">
                <label htmlFor="filter-status" className="block text-xs font-medium text-muted-foreground">Status</label>
                <Select
                  id="filter-status"
                  value={status}
                  className="text-[13px]"
                  onChange={(event) => {
                    clearResults();
                    setSelectedId(null);
                    setStatus(event.target.value as "" | TicketStatus);
                  }}
                >
                  <option value="">{messages.map.allStatuses}</option>
                  {Object.entries(STATUS_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
          {areasError && (
            <ApiErrorBanner error={areasError} context={messages.map.serviceAreasError} onRetry={refresh} />
          )}
          {(reporting.status === "unavailable" || reporting.status === "disabled") && (
            <Alert variant="warning" className="text-xs">{reporting.reason}</Alert>
          )}
        </div>
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-2 border-b border-border bg-surface-muted px-4 text-xs font-medium text-muted-foreground lg:px-5">
          <p aria-live="polite" className="tabular-nums">
            {hazardsLoading || hazardsError ? currentCityName :
              `${hazards.length}${nextCursor ? "+" : ""} ${hazards.length === 1 && !nextCursor ? "hazard" : "hazards"} in view`}
          </p>
          <button className="min-h-10 text-primary hover:underline" onClick={()=>{setHazardsLoading(true);searchHere(n=>n+1);}} disabled={hazardsLoading||!bbox}>Search this area</button>
          {hasFilters && (
            <button type="button" className="min-h-10 cursor-pointer text-primary hover:underline" onClick={resetFilters}>
              Clear filters
            </button>
          )}
        </div>
        {hazardsError ? (
          <div className="p-4">
            <ApiErrorBanner error={hazardsError} context="Could not load public hazards" onRetry={refresh} />
          </div>
        ) : (
          <HazardList
            hazards={hazards}
            selectedId={selectedId}
            loading={hazardsLoading}
            filtered={hasFilters}
            pausedReason={areasError || !activeArea ? "Check service availability or select another city." : null}
            onReset={() => handleCityChange(city)}
            onSelect={(item) => {
              setSelectedId(item.id);
              setCenter({ lat: item.latitude, lng: item.longitude });
              setViewKey((key) => key + 1);
              scrollRegion.current?.scrollTo(0, 0);
            }}
          />
        )}
        {nextCursor && !hazardsError && !hazardsLoading && (
          <div className="p-4">
            {moreError ? (
              <ApiErrorBanner error={moreError} context="Could not load more hazards" onRetry={handleLoadMore} />
            ) : (
              <Button variant="outline" className="w-full" onClick={handleLoadMore} disabled={loadingMore}>
                {loadingMore ? "Loading…" : messages.map.loadMore}
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="shrink-0 space-y-3 border-t border-border px-4 py-4 lg:px-5">
        {reportAction}
        <p className="flex gap-2 text-xs leading-4 text-muted-foreground">
          <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {messages.map.publicPrivacyNote}
        </p>
      </div>
    </aside>
  );

  const locating = locationState.status === "locating";

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
      {!expanded&&<Navigation
        loading={sessionLoading}
        identity={identity}
        onLogout={logout}
        reportState={canShowReportCta ? reporting : undefined}
        selectedCity={city}
      />}
      {logoutError && <Alert variant="error" title="Sign-out failed">{logoutError}</Alert>}
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <h1 className="sr-only lg:hidden">Public hazard map</h1>
        {mobilePanelOpen ? (
          <dialog
            ref={drawer}
            aria-label="Published hazards"
            className="map-panel fixed inset-x-0 bottom-0 top-auto mx-auto h-[86dvh] max-h-dvh w-full max-w-2xl overflow-hidden rounded-t-xl bg-surface p-0 pb-[env(safe-area-inset-bottom)] backdrop:bg-black/40"
            onCancel={(event) => {
              event.preventDefault();
              setMobilePanelOpen(false);
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) setMobilePanelOpen(false);
            }}
          >
            {panel}
          </dialog>
        ) : (
          <div hidden={expanded} className="hidden w-[368px] xl:w-[400px] shrink-0 border-r border-border lg:block 2xl:w-[432px]">{panel}</div>
        )}

        <section aria-label="Civic hazard map" className="relative isolate min-h-0 min-w-0 flex-1 bg-map-bg">
          <DynamicPublicMap
            onTileFailureChange={setTilesFailed}
            tileAttempt={tileAttempt}
            center={center}
            zoom={zoom}
            hazards={hazards}
            searchPin={searchPin}
            selectedId={selectedId}
            userPosition={userPosition}
            viewKey={viewKey}
            onSelect={(id) => {
              setSelectedId(id);
              scrollRegion.current?.scrollTo(0, 0);
              setExpanded(false);openMobilePanel();
            }}
            onBoundsChange={handleBoundsChange}
          />
          <div className="absolute left-3 top-3 w-40 rounded-md shadow-sm lg:hidden">
            <CitySelect city={city} onChange={handleCityChange} mobile />
          </div>
          <details className="absolute left-3 top-[68px] max-h-[calc(100%-7rem)] overflow-y-auto max-w-[min(16rem,calc(100%-5rem))] rounded-md border border-border bg-surface text-sm shadow-panel lg:top-3">
            <summary className="cursor-pointer px-3 py-3 font-medium">Map key</summary>
            <div className="grid gap-2 px-3 pb-3 text-xs">
              {Object.entries(STATUS_LABELS).map(([key, label]) => (
                <span key={key} className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{background: STATUS_MARKER_COLORS[key as TicketStatus].stroke}} />
                  {label}
                </span>
              ))}
              <p className="max-w-44 text-muted-foreground">Numbers count loaded hazards only. Select to zoom or cycle through pins.</p>
              <form className="grid min-w-0 gap-2 border-t border-border pt-2" onSubmit={e=>{
                e.preventDefault();
                const parts=String(new FormData(e.currentTarget).get("point")).split(",").map(s=>s.trim());
                const [lat,lng]=parts.map(Number);
                if(parts.length!==2 || !parts.every(Boolean)||!activeArea||!isPointInBounds(lat,lng,activeArea.bounds))
                  return setPlaceError("Enter latitude, longitude within this city view.");
                cancelLocation();
                setLocationState({status:"idle"});
                setPlaceError("");
                setSearchPin({lat,lng});
                setCenter({lat,lng});
                setZoom(16);
                setViewKey(k=>k+1);
                e.currentTarget.closest("details")!.open=false;
              }}>
                <label className="grid gap-1">Find coordinates<input className="min-w-0 rounded border border-border-strong bg-surface p-2" name="point" autoComplete="off" placeholder="Latitude, longitude"/></label>
                <Button type="submit" size="sm" variant="outline">Go to pin</Button>
                {placeError&&<span role="alert">{placeError}</span>}
              </form>
            </div>
          </details>
          <div className="absolute right-3 top-[104px] grid gap-2">
            <Button variant="outline" size="icon" className="size-10" title={expanded?"Exit full screen (Esc)":"Full screen map"} aria-label={expanded?"Exit full screen":"Full screen map"} aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>
              {expanded?<Minimize aria-hidden/>:<Maximize aria-hidden/>}
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={messages.map.useMyLocation}
              title={messages.map.useMyLocation}
              className="size-10 shadow-sm"
              disabled={locating || areasLoading || !!areasError}
              onClick={() => requestLocation(serviceAreas)}
            >
              {locating
                ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden="true" />
                : <LocateFixed className="size-[18px]" aria-hidden="true" />}
            </Button>
            <Button
              variant="outline"
              size="icon"
              title={`Recenter on ${currentCityName}`}
              aria-label={`Recenter on ${currentCityName}`}
              className="size-10 shadow-sm"
              onClick={() => handleCityChange(city)}
            >
              <MapPinned className="size-[18px]" aria-hidden="true" />
            </Button>
            {tilesFailed && (
              <Button variant="outline" size="icon" title="Reload map tiles" aria-label="Reload map tiles"
                onClick={() => {setTilesFailed(false); setTileAttempt(n => n + 1);}}>
                <RefreshCw className="size-[18px]" aria-hidden />
              </Button>
            )}
          </div>
          {locationMessage && (
            <div className="absolute bottom-8 left-3 flex max-w-[min(22rem,calc(100%-5rem))] items-center gap-2 rounded-md border border-border bg-surface py-1 pl-3 pr-1 text-xs leading-4 shadow-sm">
              <Crosshair aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span role="status">{locationMessage}</span>
              <Button
                aria-label="Dismiss location message"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={() => {
                  cancelLocation();
                  setLocationState({ status: "idle" });
                }}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </section>

        <div hidden={expanded} className="flex shrink-0 gap-2 border-t border-border bg-surface px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
          <Button
            ref={drawerButton}
            variant="outline"
            className="flex-1 px-2"
            onClick={openMobilePanel}
            aria-expanded={mobilePanelOpen}
            aria-haspopup="dialog"
          >
            <ChevronUp className="size-4" aria-hidden="true" />
            Hazards ({hazardsLoading || hazardsError ? "–" : hazards.length}{!hazardsLoading && nextCursor ? "+" : ""})
          </Button>
          {reportAction && <div className="flex-1">{reportAction}</div>}
        </div>
      </main>
    </div>
  );
}

function savedZoom(city: ServiceArea["slug"]) {
  try {
    const raw = sessionStorage.getItem("civicshield.zoom." + city);
    const level = Number(raw);
    if (raw && Number.isInteger(level) && level >= 0 && level <= 18) return level;
  } catch { /* Private browsing may block device storage. */ }
  return 13;
}
