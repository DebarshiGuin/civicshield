import { CircleDot, Construction, TriangleAlert, Waves, Zap } from "lucide-react";
import type { PublicHazard } from "@/lib/contracts";

const symbols = {
  pothole: Construction,
  drain: Waves,
  manhole: CircleDot,
  wiring: Zap,
  other: TriangleAlert,
};

export function HazardIcon({ category }: { category: PublicHazard["category"] }) {
  const Icon = symbols[category];
  return <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />;
}
