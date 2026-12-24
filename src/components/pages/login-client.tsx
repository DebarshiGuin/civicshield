"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, LogOut } from "lucide-react";
import { messages } from "@/lib/ui/messages";
import { ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
import { safeInternalPath } from "@/lib/contracts/destination";
import { useSession } from "@/lib/ui/use-session";
import { AppShell } from "@/components/shared/shell";
import { BrandMark } from "@/components/shared/brand-mark";
import { ApiErrorBanner, LoadingState } from "@/components/shared/status";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function LoginContent() {
  const searchParams = useSearchParams();
  const nextPath = safeInternalPath(searchParams.get("next"), "/citizen");
  const oauthError = searchParams.get("error");
  const { identity, loading, error, logout, logoutError, refresh } =
    useSession();

  const googleHref = `/api/auth/google?next=${encodeURIComponent(nextPath)}`;

  const errorText =
    oauthError === "access_denied" || oauthError === "cancelled"
      ? messages.auth.cancelled
      : oauthError
        ? messages.auth.failed
        : null;

  return (
    <AppShell identity={identity} onLogout={logout}>
      <div className="mx-auto max-w-md space-y-5 py-6 sm:py-10">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-heading">
            <BrandMark className="h-6 w-6" />
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {messages.auth.title}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            {messages.auth.subtitle}
          </p>
        </div>

        {errorText && (
          <Alert variant="warning" title="Sign-in not completed">
            {errorText}
          </Alert>
        )}

        {logoutError && (
          <Alert variant="error" title="Sign-out failed">
            {logoutError}
          </Alert>
        )}

        {loading ? (
          <LoadingState label="Checking session…" />
        ) : identity ? (
          <Card>
            <CardHeader>
              <CardTitle>Signed in</CardTitle>
              <CardDescription>
                {identity.name} · {ROLE_LABELS[identity.role]}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Link
                href={ROLE_ROUTES[identity.role]}
                className={buttonVariants()}
              >
                Open {ROLE_LABELS[identity.role]} workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Button variant="outline" onClick={logout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {messages.app.signOut}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Continue with your Google account</CardTitle>
              <CardDescription>{messages.auth.newAccountNote}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {error && error.code !== "UNAUTHENTICATED" && (
                <ApiErrorBanner
                  error={error}
                  context="Authentication service status"
                  onRetry={refresh}
                />
              )}

              <a
                href={googleHref}
                className={buttonVariants({
                  size: "lg",
                  className: "w-full",
                })}
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.2-.9 2.22-1.92 2.9v2.4h3.1c1.82-1.67 2.87-4.14 2.87-7.08 0-.38-.04-.76-.14-1.14Z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.78"
                    d="M12.17 21c2.6 0 4.78-.86 6.37-2.34l-3.1-2.4c-.86.58-1.96.92-3.27.92-2.52 0-4.65-1.7-5.41-3.98H3.57v2.5A9.62 9.62 0 0 0 12.17 21Z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.6"
                    d="M6.76 13.2a5.76 5.76 0 0 1 0-3.68V7.02H3.57a9.62 9.62 0 0 0 0 8.68l3.19-2.5Z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.88"
                    d="M12.17 6.82c1.42 0 2.69.49 3.69 1.44l2.77-2.77C16.95 3.92 14.77 3 12.17 3a9.62 9.62 0 0 0-8.6 5.32l3.19 2.5c.76-2.28 2.89-4 5.41-4Z"
                  />
                </svg>
                {messages.auth.googleButton}
              </a>

              <p className="text-xs leading-relaxed text-muted-foreground">
                {messages.auth.privacyNote}
              </p>

              <div className="border-t border-border pt-3 text-center">
                <Link
                  href="/"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Browse public hazard map without signing in
                </Link>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

export function LoginClient() {
  return (
    <Suspense fallback={<LoadingState label="Loading sign-in…" />}>
      <LoginContent />
    </Suspense>
  );
}
