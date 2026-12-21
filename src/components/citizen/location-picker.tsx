"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, MapPin } from "lucide-react";
import { CITY_CENTERS } from "@/lib/ui/format";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

const DynamicLocationMap = dynamic(
  () => import("@/components/citizen/location-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center rounded-md border border-border bg-muted/40 text-sm text-muted-foreground">
        Loading interactive map…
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
}: {
  city: "durgapur" | "bardhaman";
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  error?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsWarning, setGpsWarning] = useState<string | null>(null);
  const center = CITY_CENTERS[city];

  function handleUseGps() {
    setGpsStatus(null);
    setGpsWarning(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsWarning(
        "Browser geolocation is unavailable. Use the map pin or enter coordinates manually."
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const accuracy =
          Number.isFinite(pos.coords.accuracy) && pos.coords.accuracy > 0
            ? Math.round(pos.coords.accuracy)
            : 100;
        onChange({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          source: "gps",
          accuracy_m: accuracy,
        });
        setGpsStatus(
          `GPS fix captured (±${accuracy} m accuracy). Click the map to switch to a manual pin if needed.`
        );
      },
      (err) => {
        setLocating(false);
        setGpsWarning(
          `GPS unavailable (${err.message || "permission denied"}). Switched to manual pin mode — tap the map to adjust.`
        );
        onChange({
          ...value,
          source: "manual",
          accuracy_m: null,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function handleManualPick(lat: number, lng: number) {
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
        <div className="space-y-0.5">
          <span className="text-sm font-medium text-foreground">
            Hazard location
          </span>
          <p className="text-xs text-muted-foreground">
            Reference pin only — map does not auto-detect municipal wards. Select
            your ward manually below.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleUseGps}
          disabled={locating}
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          {locating ? "Getting GPS…" : "Use GPS location"}
        </Button>
      </div>

      {gpsStatus && <Alert variant="success">{gpsStatus}</Alert>}
      {gpsWarning && <Alert variant="warning">{gpsWarning}</Alert>}

      <DynamicLocationMap
        center={center}
        position={{ lat: value.latitude, lng: value.longitude }}
        onPick={handleManualPick}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="loc-lat">Latitude</Label>
          <Input
            id="loc-lat"
            type="number"
            step="0.000001"
            value={value.latitude}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num)) {
                handleManualPick(num, value.longitude);
              }
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="loc-lng">Longitude</Label>
          <Input
            id="loc-lng"
            type="number"
            step="0.000001"
            value={value.longitude}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num)) {
                handleManualPick(value.latitude, num);
              }
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="loc-source">Source / accuracy</Label>
          <div
            id="loc-source"
            className="flex h-10 items-center gap-1.5 rounded-md border border-border bg-muted/40 px-3 text-xs font-medium text-foreground"
          >
            <MapPin className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            {value.source === "gps"
              ? `GPS (±${value.accuracy_m ?? "?"} m)`
              : "Manual pin (accuracy: null)"}
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
