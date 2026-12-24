import type { Metadata } from "next";
import { CitizenReportClient } from "@/components/pages/citizen-report-client";

export const metadata: Metadata = {
  title: "Report a hazard",
};

export default function CitizenReportPage() {
  return <CitizenReportClient />;
}
