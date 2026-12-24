import type { Metadata } from "next";
import { PublicMapApp } from "@/components/public/public-map-app";

export const metadata: Metadata = {
  title: { absolute: "CivicShield" },
};

export default function HomePage() {
  return <PublicMapApp />;
}
