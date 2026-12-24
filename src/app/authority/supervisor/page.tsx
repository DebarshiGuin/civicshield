import type { Metadata } from "next";
import { AuthoritySupervisorClient } from "@/components/pages/authority-supervisor-client";

export const metadata: Metadata = {
  title: "Supervisor console",
};

export default function AuthoritySupervisorPage() {
  return <AuthoritySupervisorClient />;
}
