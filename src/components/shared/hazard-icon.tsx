import { CircleDot, Construction, TriangleAlert, Waves, Zap, Route, Footprints, TrafficCone, Signpost, Fence, Droplets, Pipette, WavesLadder, UtilityPole, Lightbulb, Trash2, TreeDeciduous, Building, Landmark } from "lucide-react";
import type { PublicHazard } from "@/lib/contracts";

const symbols = {
  pothole: Construction,
  drain: Waves,
  manhole: CircleDot,
  wiring: Zap,
  damaged_road: Route, footpath: Footprints, signal: TrafficCone, road_sign: Signpost, obstruction: Fence,
  waterlogging: Droplets, pipe_leak: Pipette, sewage: WavesLadder, pole: UtilityPole, streetlight: Lightbulb,
  garbage: Trash2, fallen_tree: TreeDeciduous, structure: Building, facility: Landmark,
  other: TriangleAlert,
};

export function HazardIcon({ category }: { category: PublicHazard["category"] }) {
  const Icon = symbols[category];
  return <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />;
}
