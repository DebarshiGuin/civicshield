"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import { messages } from "@/lib/ui/messages";
import { ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
import { safeInternalPath } from "@/lib/contracts/destination";
import { useSession } from "@/lib/ui/use-session";
import { AppShell } from "@/components/shared/shell";
import { ApiErrorBanner, LoadingState } from "@/components/shared/status";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

function LoginContent() {
  const searchParams = useSearchParams();
  const nextPath = safeInternalPath(searchParams.get("next"), "/");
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
    <AppShell loading={loading} identity={identity} onLogout={logout}>
      <section className="mx-auto my-4 max-w-md overflow-hidden rounded-lg border border-border bg-surface shadow-panel sm:my-[8vh]">
        <div className="space-y-5 p-6 sm:p-8">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-heading">
              {identity ? "Signed in" : messages.auth.title}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {identity ? identity.name : messages.auth.subtitle}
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
            <Link
              href={ROLE_ROUTES[identity.role]}
              className={buttonVariants()}
            >
              Open {ROLE_LABELS[identity.role]} workspace
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <>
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

              <div className="flex gap-3 border-t border-border pt-5 text-label leading-relaxed text-muted-foreground">
                <LockKeyhole
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>{messages.auth.newAccountNote}</p>
              </div>
            </>
          )}
        </div>
        <Link
          href="/"
          className="flex items-center justify-center gap-2 border-t border-border bg-surface-muted px-4 py-4 text-label font-medium text-heading hover:underline focus-visible:-outline-offset-2"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Browse public hazard map without signing in
        </Link>
      </section>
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
