import type { Metadata } from "next";
import { AuthorityStaffClient } from "@/components/pages/authority-staff-client";

export const metadata: Metadata = {
  title: "Department queue",
};

export default function AuthorityStaffPage() {
  return <AuthorityStaffClient />;
}
