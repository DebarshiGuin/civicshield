"use client";

import "leaflet/dist/leaflet.css";
import type { CircleMarker as LeafletCircle, Tooltip as LeafletTooltip } from "leaflet";
import { HazardIcon } from "@/components/shared/hazard-icon";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
  searchPin: { lat: number; lng: number } | null;
  onTileFailureChange: (failed: boolean) => void;
  tileAttempt: number;
  selectedId: string | null;
  userPosition: { lat: number; lng: number } | null;
  viewKey: number;
  onSelect: (id: string) => void;
  onBoundsChange: (bounds: MapBounds, level: number) => void;
}

function getBbox(map: ReturnType<typeof useMap>): MapBounds {
  const b = map.getBounds();
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Let Leaflet jump directly for distant moves. A forced pan across two
// cities can otherwise request many tiles that never become useful.
function moveOptions() {
  if (reducedMotion()) return { animate: false };
  const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--motion-map"));
  return { pan: { duration: (ms || 300) / 1000 } };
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
  onBoundsChange: (bounds: MapBounds, level: number) => void;
}) {
  const map = useMap();
  useEffect(()=>{
    const resize=new ResizeObserver(()=>map.invalidateSize({pan:false}));
    resize.observe(map.getContainer());
    return ()=>resize.disconnect();
  },[map]);
  useMapEvents({
    moveend() {
      onBoundsChange(getBbox(map), map.getZoom());
    },
  });

  const initialized = useRef(false);
  const lastViewKey = useRef(viewKey);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      onBoundsChange(getBbox(map), map.getZoom());
    }
  }, [map, onBoundsChange]);

  useEffect(() => {
    if (lastViewKey.current === viewKey) return;
    lastViewKey.current = viewKey;
    // moveend reports the final bounds, including when the offset is zero.
    map.setView([center.lat, center.lng], zoom, moveOptions());
  }, [center.lat, center.lng, zoom, viewKey, map, onBoundsChange]);

  return null;
}

export default function PublicMap({
  center,
  zoom,
  hazards,
  onTileFailureChange,
  tileAttempt,
  selectedId,
  userPosition,
  searchPin,
  viewKey,
  onSelect,
  onBoundsChange,
}: PublicMapProps) {
  const failedTiles = useRef(new Set<HTMLImageElement>());
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const ringColor = isDark ? "#fafafa" : "#18181b";

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      zoomControl={false}
      zoomAnimation={!reducedMotion()}
      fadeAnimation={!reducedMotion()}
      inertia={!reducedMotion()}
      worldCopyJump
      scrollWheelZoom
      className="h-full w-full"
      aria-label="Interactive public hazard map"
    >
      <ZoomControl position="topright" />
      <TileLayer
        key={tileAttempt}
        eventHandlers={{
          loading: () => {
            for (const tile of failedTiles.current) {
              if (!tile.isConnected) failedTiles.current.delete(tile);
            }
            if (!failedTiles.current.size) onTileFailureChange(false);
          },
          tileerror: ({tile}) => {
            failedTiles.current.add(tile);
            onTileFailureChange(true);
          },
          tileunload: ({tile}) => {
            if (failedTiles.current.delete(tile) && !failedTiles.current.size) onTileFailureChange(false);
          },
        }}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={18}
      />
      <MapController
        center={center}
        zoom={zoom}
        viewKey={viewKey}
        onBoundsChange={onBoundsChange}
      />

      {searchPin && (
        <CircleMarker
          center={searchPin}
          radius={22}
          interactive={false}
          pathOptions={{color: ringColor, weight: 3, dashArray: "5 4", fill: false}}
        >
          <Tooltip permanent direction="bottom" offset={[0, 23]}>Searched coordinates</Tooltip>
        </CircleMarker>
      )}
      {userPosition && (
        <CircleMarker
          center={[userPosition.lat, userPosition.lng]}
          radius={7}
          pathOptions={{
            color: "#fff",
            className: "location-indicator",
            fillColor: "#2563eb",
            fillOpacity: 1,
            weight: 3,
          }}
        >
          <Tooltip>Your approximate location</Tooltip>
        </CircleMarker>
      )}

      <Markers {...{hazards, selectedId, onSelect, ringColor}} />
    </MapContainer>
  );
}

// Stable world-pixel cells prevent regrouping on every pan. Only loaded public
// records participate. Coincident generalized pins cycle at maximum zoom.
function Markers({hazards, selectedId, onSelect, ringColor}:
  Pick<PublicMapProps, "hazards" | "selectedId" | "onSelect"> & {ringColor: string}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({zoomend: () => setZoom(map.getZoom())});
  const groups = useMemo(() => {
    const cells = new Map<string, PublicHazard[]>();
    for (const item of hazards) {
      const point = map.project([item.latitude, item.longitude], zoom);
      const key = Math.floor(point.x / 32) + ":" + Math.floor(point.y / 32);
      const group = cells.get(key);
      if (group) group.push(item);
      else cells.set(key, [item]);
    }
    return Array.from(cells.values());
  }, [hazards, map, zoom]);
  return groups.map(group => (
    <HazardMarker key={group[0].id} {...{group, zoom, selectedId, onSelect, ringColor}} />
  ));
}

function HazardMarker({group, zoom, selectedId, onSelect, ringColor}:
  Pick<PublicMapProps, "selectedId" | "onSelect"> & {
    group: PublicHazard[];
    zoom: number;
    ringColor: string;
  }) {
  const map = useMap();
  const marker = useRef<LeafletCircle>(null);
  const symbol = useRef<LeafletTooltip>(null);
  const index = group.findIndex(item => item.id === selectedId);
  const hazard = group[Math.max(index, 0)];
  const clustered = group.length > 1;
  const selected = index !== -1;
  const label = clustered
    ? group.length + " loaded hazards. " + (zoom < 18 ? "Zoom in" : "Select next hazard")
    : `${CATEGORY_LABELS[hazard.category]} — ${STATUS_LABELS[hazard.status]}`;

  useEffect(() => {
    const node = marker.current?.getElement();
    if (!node) return;
    node.setAttribute("role", "button");
    node.setAttribute("title", label);
    node.setAttribute("aria-label", label);
    node.setAttribute("aria-pressed", String(selected));
    node.setAttribute("tabindex", "0");
    symbol.current?.getElement()?.setAttribute("aria-label", label);
  }, [label, selected]);

  function activate() {
    if (clustered && zoom < 18) {
      map.setView([hazard.latitude, hazard.longitude], Math.min(zoom + 2, 18), moveOptions());
    } else {
      onSelect(group[(index + 1) % group.length].id);
    }
  }

  return (
    <CircleMarker
      ref={marker}
      center={[hazard.latitude, hazard.longitude]}
      radius={selected ? 19 : 16}
      pathOptions={{
        color: selected ? ringColor : "#fff",
        fillColor: clustered ? "#27272a" : STATUS_MARKER_COLORS[hazard.status].stroke,
        fillOpacity: 1,
        weight: selected ? 4 : 2,
        className: "hazard-marker drop-shadow-sm",
      }}
      eventHandlers={{
        // React Leaflet replaces both listeners as the selection changes.
        keydown: ({ originalEvent }) => {
          if (originalEvent.key === "Enter" || originalEvent.key === " ") {
            originalEvent.preventDefault();
            originalEvent.stopPropagation();
            activate();
          }
        },
        click: activate,
      }}
    >
      <Tooltip ref={symbol} permanent direction="center" className="hazard-symbol">
        {clustered ? group.length : <HazardIcon category={hazard.category} />}
      </Tooltip>
    </CircleMarker>
  );
}
