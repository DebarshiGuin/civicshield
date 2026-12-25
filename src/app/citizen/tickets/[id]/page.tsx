import type { Metadata } from "next";
import { CitizenTicketDetailClient } from "@/components/pages/citizen-ticket-detail-client";

export const metadata: Metadata = {
  title: "Ticket detail",
};

export default function CitizenTicketDetailPage() {
  return <CitizenTicketDetailClient />;
}
