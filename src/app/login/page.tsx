import type { Metadata } from "next";
import { LoginClient } from "@/components/pages/login-client";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return <LoginClient />;
}
