"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { ROLE_ROUTES } from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";
import { AuthorityPortalFrame } from "@/components/authority/authority-shell";
import { ApiErrorBanner, LoadingState } from "@/components/shared/status";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

function RedirectToRole({
  role,
}: {
  role: "verifier" | "staff" | "supervisor" | "admin";
}) {
  const router = useRouter();
  useEffect(() => {
    router.replace(ROLE_ROUTES[role]);
  }, [role, router]);
  return <LoadingState label="Opening assigned workspace…" />;
}

export function AuthorityPortalClient() {
  return (
    <AuthorityPortalFrame>
      {({ identity, loading, error, refresh }) => {
        if (loading)
          return <LoadingState label="Verifying authority session…" />;
        if (error) {
          const isUnauth = error.code === "UNAUTHENTICATED";
          return (
            <div className="mx-auto max-w-lg space-y-4 py-8">
              <ApiErrorBanner
                error={error}
                context={isUnauth ? "Sign-in required" : "Session check failed"}
                onRetry={isUnauth ? undefined : refresh}
              />
              <Link
                href="/login?next=%2Fauthority"
                className={buttonVariants()}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {messages.auth.googleButton}
              </Link>
            </div>
          );
        }
        if (!identity) {
          return (
            <Alert variant="warning" title="Sign-in required">
              <p>Sign in with an authorized account to open this portal.</p>
              <div className="mt-3">
                <Link
                  href="/login?next=%2Fauthority"
                  className={buttonVariants({ size: "sm" })}
                >
                  {messages.auth.googleButton}
                </Link>
              </div>
            </Alert>
          );
        }
        if (identity.role === "citizen") {
          return (
            <Alert variant="error" title="Access restricted">
              <p>{messages.auth.accessDenied}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/citizen"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  My reports
                </Link>
                <Link
                  href="/"
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  Public map
                </Link>
              </div>
            </Alert>
          );
        }
        return <RedirectToRole role={identity.role} />;
      }}
    </AuthorityPortalFrame>
  );
}
