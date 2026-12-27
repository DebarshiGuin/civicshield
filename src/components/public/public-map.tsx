"use client";

import "leaflet/dist/leaflet.css";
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
    map.setView([center.lat, center.lng], zoom, { animate: false });
    onBoundsChange(getBbox(map), map.getZoom());
  }, [center.lat, center.lng, zoom, viewKey, map, onBoundsChange]);

  useMapEvents({
    moveend() {
      onBoundsChange(getBbox(map), map.getZoom());
    },
  });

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
  return (
    <>
      {groups.map(group => {
        const hazard = group.find(item => item.id === selectedId) ?? group[0];
        const clustered = group.length > 1;
        function activate() {
          if (clustered && zoom < 18) {
            map.setView([hazard.latitude, hazard.longitude], Math.min(zoom + 2, 18), {animate: false});
          } else {
            const index = group.findIndex(item => item.id === selectedId);
            onSelect(group[(index + 1) % group.length].id);
          }
        }
        const colors = STATUS_MARKER_COLORS[hazard.status];
        const isSelected = hazard.id === selectedId;
        const label = clustered
          ? group.length + " loaded hazards. " + (zoom < 18 ? "Zoom in" : "Select next hazard")
          : `${CATEGORY_LABELS[hazard.category]} — ${STATUS_LABELS[hazard.status]}`;
        return (
          <CircleMarker
            key={hazard.id + label}
            center={[hazard.latitude, hazard.longitude]}
            radius={isSelected ? 19 : 16}
            pathOptions={{
              color: isSelected ? ringColor : "#fff",
              fillColor: clustered ? "#27272a" : colors.stroke,
              fillOpacity: 1,
              weight: isSelected ? 4 : 2,
              className: "drop-shadow-sm",
            }}
            eventHandlers={{
              add: (event) => {
                const node = event.target.getElement() as SVGElement | undefined;
                if (!node) return;
                node.setAttribute("role", "button");
                node.setAttribute("title", label);
                node.setAttribute("aria-label", label);
                node.setAttribute("tabindex", "0");
                node.onkeydown = (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    activate();
                  }
                };
              },
              click: () => activate(),
            }}
          >
            <Tooltip permanent direction="center" className="hazard-symbol"
              eventHandlers={{add: e => e.target.getElement()?.setAttribute("aria-label",label)}}>
              {clustered ? group.length : <HazardIcon category={hazard.category} />}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
}
