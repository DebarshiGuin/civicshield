import { redirect } from "next/navigation";

export default function LegacyVerifierRedirect() {
  redirect("/authority/verifier");
}
