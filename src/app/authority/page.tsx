import type { Metadata } from "next";
import { AuthorityPortalClient } from "@/components/pages/authority-portal-client";

export const metadata: Metadata = {
  title: "Authority portal",
};

export default function AuthorityPortalPage() {
  return <AuthorityPortalClient />;
}
