import type { ServiceArea } from "@/lib/contracts";

export function isPointInBounds(
  lat: number,
  lng: number,
  bounds: [number, number, number, number]
): boolean {
  const [west, south, east, north] = bounds;
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

export function findServiceAreaForPoint(
  areas: ServiceArea[],
  lat: number,
  lng: number
): ServiceArea | null {
  return areas.find((a) => isPointInBounds(lat, lng, a.bounds)) ?? null;
}

// Limit wide views to the selected city's extent with room for the public grid.
export function visibleBounds(view: ServiceArea["bounds"], area?: ServiceArea["bounds"]) {
  const [w,s,e,n] = view;
  if (e-w <= 1 && n-s <= 1 && w >= -180 && e <= 180 && s >= -90 && n <= 90) return view;
  if (!area) return null;
  const bounds: ServiceArea["bounds"] = [
    Math.max(w,area[0]-0.005),Math.max(s,area[1]-0.005),
    Math.min(e,area[2]+0.005),Math.min(n,area[3]+0.005),
  ];
  return bounds[2] > bounds[0] && bounds[3] > bounds[1] ? bounds : null;
}
