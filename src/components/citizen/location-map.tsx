"use client";

import "leaflet/dist/leaflet.css";
import React, { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

export interface MapProps {
  center: { lat: number; lng: number };
  position: { lat: number; lng: number };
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
  return (
    <div className="overflow-hidden rounded-md border border-border">
      <MapContainer
        center={[position.lat, position.lng]}
        zoom={14}
        scrollWheelZoom={false}
        className="h-64 w-full"
        aria-label="Interactive reference map for selecting hazard location"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={18}
        />
        <Recenter center={center} />
        <ClickHandler onPick={onPick} />
        <CircleMarker
          center={[position.lat, position.lng]}
          radius={9}
          pathOptions={{
            color: "#0f1f2a",
            fillColor: "#0f766e",
            fillOpacity: 0.85,
            weight: 3,
          }}
        />
      </MapContainer>
    </div>
  );
}
