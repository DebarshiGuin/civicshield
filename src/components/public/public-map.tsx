"use client";

import "leaflet/dist/leaflet.css";
import React, { useEffect, useRef } from "react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { PublicHazard } from "@/lib/contracts";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  STATUS_MARKER_COLORS,
} from "@/lib/ui/format";
import { useTheme } from "@/components/shared/theme-provider";

export type MapBounds = [number, number, number, number]; // [west, south, east, north]

interface PublicMapProps {
  center: { lat: number; lng: number };
  zoom: number;
  hazards: PublicHazard[];
  selectedId: string | null;
  userPosition: { lat: number; lng: number } | null;
  viewKey: number;
  onSelect: (id: string) => void;
  onBoundsChange: (bounds: MapBounds) => void;
}

function getBbox(map: ReturnType<typeof useMap>): MapBounds {
  const b = map.getBounds();
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
}

function MapController({
  center,
  zoom,
  viewKey,
  onBoundsChange,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  viewKey: number;
  onBoundsChange: (bounds: MapBounds) => void;
}) {
  const map = useMap();
  const initialized = useRef(false);
  const lastViewKey = useRef(viewKey);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      onBoundsChange(getBbox(map));
    }
  }, [map, onBoundsChange]);

  useEffect(() => {
    if (lastViewKey.current === viewKey) return;
    lastViewKey.current = viewKey;
    map.setView([center.lat, center.lng], zoom, { animate: false });
    onBoundsChange(getBbox(map));
  }, [center.lat, center.lng, zoom, viewKey, map, onBoundsChange]);

  useMapEvents({
    moveend() {
      onBoundsChange(getBbox(map));
    },
  });

  return null;
}

export default function PublicMap({
  center,
  zoom,
  hazards,
  selectedId,
  userPosition,
  viewKey,
  onSelect,
  onBoundsChange,
}: PublicMapProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const ringColor = isDark ? "#fafafa" : "#18181b";

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      zoomControl={false}
      worldCopyJump
      scrollWheelZoom
      className="h-full w-full"
      aria-label="Interactive public hazard map"
    >
      <ZoomControl position="topright" />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={18}
      />
      <MapController
        center={center}
        zoom={zoom}
        viewKey={viewKey}
        onBoundsChange={onBoundsChange}
      />

      {userPosition && (
        <CircleMarker
          center={[userPosition.lat, userPosition.lng]}
          radius={7}
          pathOptions={{
            color: "#fff",
            fillColor: "#2563eb",
            fillOpacity: 1,
            weight: 3,
          }}
        >
          <Tooltip>Your approximate location</Tooltip>
        </CircleMarker>
      )}

      {hazards.map((hazard) => {
        const colors = STATUS_MARKER_COLORS[hazard.status];
        const isSelected = hazard.id === selectedId;
        const label = `${CATEGORY_LABELS[hazard.category]} — ${STATUS_LABELS[hazard.status]}`;
        return (
          <CircleMarker
            key={hazard.id}
            center={[hazard.latitude, hazard.longitude]}
            radius={isSelected ? 14 : 11}
            pathOptions={{
              color: isSelected ? ringColor : "#fff",
              fillColor: colors.fill,
              fillOpacity: 1,
              weight: isSelected ? 4 : 2,
              className: "drop-shadow-sm",
            }}
            eventHandlers={{
              add: (event) => {
                const node = event.target.getElement() as SVGElement | undefined;
                if (!node) return;
                node.setAttribute("role", "button");
                node.setAttribute("aria-label", label);
                node.setAttribute("tabindex", "0");
                node.onkeydown = (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelect(hazard.id);
                  }
                };
              },
              click: () => onSelect(hazard.id),
            }}
          >
            <Tooltip>{label}</Tooltip>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
