import { redirect } from "next/navigation";

export default function LegacySupervisorRedirect() {
  redirect("/authority/supervisor");
}
