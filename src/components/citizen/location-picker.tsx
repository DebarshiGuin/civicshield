"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, MapPin } from "lucide-react";
import { Location } from "@/lib/contracts";
import { DEFAULT_CITY_CENTERS } from "@/lib/ui/format";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

const DynamicLocationMap = dynamic(
  () => import("@/components/citizen/location-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center rounded-md border border-border bg-map-bg text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  }
);

export interface LocationValue {
  latitude: number;
  longitude: number;
  source: "gps" | "manual";
  accuracy_m: number | null;
}

export function LocationPicker({
  city,
  value,
  onChange,
  error,
  coverageWarning,
  locating,
  setLocating,
}: {
  city: "durgapur" | "bardhaman";
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  error?: string;
  coverageWarning?: string | null;
  locating: boolean;
  setLocating: (value: boolean) => void;
}) {
  const generation = useRef(0);
  useLayoutEffect(
    () => () => {
      generation.current++;
    },
    []
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsWarning, setGpsWarning] = useState<string | null>(null);
  const center = DEFAULT_CITY_CENTERS[city];

  const position = Location.safeParse(value).success
    ? { lat: value.latitude, lng: value.longitude }
    : null;

  function handleUseGps() {
    const request = ++generation.current;
    setGpsStatus(null);
    setGpsWarning(null);
    setLocating(true);

    function fallback(reason: string) {
      if (generation.current !== request) return;
      setLocating(false);
      setGpsWarning(
        `GPS unavailable (${reason}). Click the map or enter coordinates manually.`
      );

    }

    try {
      if (!navigator.geolocation) return fallback("unsupported browser");
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (generation.current !== request) return;
          const fix = Location.safeParse({
            latitude: coords.latitude,
            longitude: coords.longitude,
            source: "gps",
            accuracy_m: coords.accuracy,
          });
          if (!fix.success) {
            return fallback("invalid coordinates or accuracy");
          }
          setLocating(false);
          onChange(fix.data);
          if (coords.accuracy > 100) setGpsWarning("Low GPS accuracy. Check the pin and move it to the hazard if needed.");
          setGpsStatus(
            `GPS fix captured (±${coords.accuracy} m accuracy). Click the map to switch to a manual pin.`
          );
        },
        (err) => {
          if (err.code === (err.TIMEOUT ?? 3)) {
            fallback("request timed out");
          } else if (err.code === (err.PERMISSION_DENIED ?? 1)) {
            fallback("permission denied");
          } else {
            fallback(err.message || "location unavailable");
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } catch {
      fallback("location access denied");
    }
  }

  function handleManualPick(lat: number, lng: number) {
    generation.current++;
    setLocating(false);
    setGpsStatus(null);
    setGpsWarning(null);
    onChange({
      latitude: lat,
      longitude: lng,
      source: "manual",
      accuracy_m: null,
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-heading">Hazard location</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleUseGps}
          disabled={locating}
        >
          <Crosshair className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          {locating ? "Getting GPS…" : "Use GPS location"}
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        Place the pin on the hazard. Use GPS only if you’re at the site.
      </p>

      {gpsStatus && <Alert variant="success">{gpsStatus}</Alert>}
      {gpsWarning && <Alert variant="warning">{gpsWarning}</Alert>}

      <DynamicLocationMap
        center={position ?? center}
        position={position}
        onPick={handleManualPick}
      />

      {coverageWarning && (
        <Alert variant="warning" title="Pin outside service area">
          {coverageWarning}
        </Alert>
      )}

      <details className="rounded-md border border-border">
        <summary className="cursor-pointer px-3 py-3 text-sm font-medium">Advanced location · Enter coordinates</summary>
        <div className="grid grid-cols-2 gap-3 px-3 pb-3">
        <div className="space-y-1">
          <Label htmlFor="loc-lat">Latitude</Label>
          <Input
            id="loc-lat"
            type="number"
            step="any"
            value={Number.isFinite(value.latitude) ? value.latitude : ""}
            aria-invalid={Boolean(error || coverageWarning)}
            aria-describedby={error ? "location-error" : undefined}
            onChange={(e) =>
              handleManualPick(e.target.valueAsNumber, value.longitude)
            }
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="loc-lng">Longitude</Label>
          <Input
            id="loc-lng"
            type="number"
            step="any"
            value={Number.isFinite(value.longitude) ? value.longitude : ""}
            aria-invalid={Boolean(error || coverageWarning)}
            aria-describedby={error ? "location-error" : undefined}
            onChange={(e) =>
              handleManualPick(value.latitude, e.target.valueAsNumber)
            }
          />
        </div>
        </div>
      </details>
      <div>
        <div
          id="loc-source" role="status"
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
        >
          <MapPin
            className="h-3.5 w-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          {value.source === "gps"
            ? `GPS (±${value.accuracy_m ?? "?"} m)`
            : position ? "Manual pin" : "No pin selected"}
        </div>
      </div>

      {error && (
        <p id="location-error" role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
