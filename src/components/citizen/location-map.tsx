"use client";

import "leaflet/dist/leaflet.css";
import React, { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";

export interface MapProps {
  center: { lat: number; lng: number };
  position: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
}

function Recenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom(), { animate: false });
  }, [center.lat, center.lng, map]);
  return null;
}

function ClickHandler({
  onPick,
}: {
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onPick(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    },
  });
  return null;
}

export default function LocationMap({ center, position, onPick }: MapProps) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="overflow-hidden rounded-md border border-border bg-map-bg">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={14}
        zoomAnimation={!reduce}
        fadeAnimation={!reduce}
        inertia={!reduce}
        zoomControl={false}
        scrollWheelZoom={false}
        className="h-64 w-full"
        aria-label="Interactive reference map for selecting hazard location"
      >
        <ZoomControl position="topright" />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={18}
        />
        <Recenter center={center} />
        <ClickHandler onPick={onPick} />
        {position && <CircleMarker
          center={[position.lat, position.lng]}
          radius={10}
          interactive={false}
          pathOptions={{
            color: "#fff",
            fillColor: "#2563eb",
            fillOpacity: 1,
            className: "location-indicator drop-shadow-sm",
            weight: 3,
          }}
        />}
      </MapContainer>
    </div>
  );
}
