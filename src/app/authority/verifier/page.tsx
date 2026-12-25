import type { Metadata } from "next";
import { AuthorityVerifierClient } from "@/components/pages/authority-verifier-client";

export const metadata: Metadata = {
  title: "Verifier queue",
};

export default function AuthorityVerifierPage() {
  return <AuthorityVerifierClient />;
}
