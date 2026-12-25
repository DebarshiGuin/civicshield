import type { Metadata } from "next";
import { CitizenDashboardClient } from "@/components/pages/citizen-dashboard-client";

export const metadata: Metadata = {
  title: "My reports",
};

export default function CitizenPage() {
  return <CitizenDashboardClient />;
}
