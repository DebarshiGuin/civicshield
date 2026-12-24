import type { Metadata } from "next";
import { AuthorityAdminClient } from "@/components/pages/authority-admin-client";

export const metadata: Metadata = {
  title: "Administration",
};

export default function AuthorityAdminPage() {
  return <AuthorityAdminClient />;
}
