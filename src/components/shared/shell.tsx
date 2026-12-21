"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { isPreviewParam } from "@/lib/ui/format";
import { useSession } from "@/lib/ui/use-session";
import type { WorkspaceProps } from "@/lib/ui/use-workspace";
import React from "react";
import Link from "next/link";
import { ShieldAlert, LogIn } from "lucide-react";
import type { Identity, Role } from "@/lib/contracts";
import { ROLE_LABELS, ROLE_ROUTES, withPreview } from "@/lib/ui/format";
import { PREVIEW_BANNER_TEXT } from "@/fixtures/ui";
import { Navigation } from "@/components/navigation";
import { ApiErrorBanner, LoadingState } from "@/components/shared/status";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

export function PreviewBanner({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div
      role="status"
      className="border-b border-amber-400 bg-amber-100 px-4 py-2 text-center text-xs font-semibold tracking-wide text-amber-950"
    >
      <span className="inline-flex items-center gap-1.5">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {PREVIEW_BANNER_TEXT}
      </span>
    </div>
  );
}

export function AppShell({
  identity,
  preview,
  onLogout,
  children,
}: {
  identity: Identity | null;
  preview: boolean;
  onLogout?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">

      <div className="sticky top-0 z-30">
        <PreviewBanner show={preview} />
        <Navigation identity={identity} preview={preview} onLogout={onLogout} />
      </div>
      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
      <footer className="border-t border-border bg-surface px-4 py-4 text-center text-xs text-muted-foreground">
        CivicShield v0.1 · Academic demonstration using synthetic data for
        Durgapur and Bardhaman · No municipal or government affiliation.
      </footer>
    </div>
  );
}

export function RoleGate({
  identity,
  loading,
  error,
  requiredRole,
  onRetry,
  children,
}: {
  identity: Identity | null;
  loading: boolean;
  error: { code: string; message: string } | null;
  requiredRole: Role | Role[];
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (loading) {
    return <LoadingState label="Verifying signed session…" />;
  }

  if (error) {
    const isUnauth = error.code === "UNAUTHENTICATED";
    return (
      <div className="space-y-4">
        <ApiErrorBanner
          error={error}
          context={isUnauth ? "Sign-in required" : "Session check failed"}
          onRetry={isUnauth ? undefined : onRetry}
        />
        <div className="flex flex-wrap gap-3">
          <Link href="/login" className={buttonVariants()}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Go to sign in
          </Link>
          <Link
            href={withPreview(
              ROLE_ROUTES[Array.isArray(requiredRole) ? requiredRole[0] : requiredRole],
              true
            )}
            className={buttonVariants({ variant: "outline" })}
          >
            Open synthetic preview
          </Link>
        </div>
      </div>
    );
  }

  if (!identity) {
    return (
      <Alert variant="warning" title="Sign-in required">
        <p>You must sign in to view this workspace.</p>
        <div className="mt-3">
          <Link href="/login" className={buttonVariants({ size: "sm" })}>
            Sign in
          </Link>
        </div>
      </Alert>
    );
  }

  const allowedRoles = Array.isArray(requiredRole)
    ? requiredRole
    : [requiredRole];
  if (!allowedRoles.includes(identity.role)) {
    return (
      <Alert variant="error" title="Role mismatch (access controlled by server)">
        <p>
          You are signed in as{" "}
          <strong>{ROLE_LABELS[identity.role]}</strong> ({identity.handle}). This
          view is designed for{" "}
          <strong>
            {allowedRoles.map((r) => ROLE_LABELS[r]).join(" / ")}
          </strong>
          . Server API checks remain authoritative.
        </p>
        <div className="mt-3">
          <Link
            href={ROLE_ROUTES[identity.role]}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Go to {ROLE_LABELS[identity.role]} workspace
          </Link>
        </div>
      </Alert>
    );
  }

  return <>{children}</>;
}

type WorkspaceOptions = { role: Role; content: React.ComponentType<WorkspaceProps> };

// Remount all session, form and queue state when switching between live and
// synthetic screens, even on same-path client navigation.
export function Workspace(props: WorkspaceOptions) {
  const preview = isPreviewParam(useSearchParams().get("preview"));
  const path = usePathname();
  return <SessionGate key={path + ":" + preview} {...props} preview={preview} />;
}

function SessionGate({ role, content: Content, preview }: WorkspaceOptions & { preview: boolean }) {
  const { identity, loading, error, refresh, logout, logoutError } = useSession(preview, role);
  return (
    <AppShell identity={identity} preview={preview} onLogout={logout}>
      {logoutError && <Alert variant="error" title="Sign-out failed">{logoutError}</Alert>}
      <RoleGate identity={identity} loading={loading} error={error} requiredRole={role} onRetry={refresh}>
        {identity && <Content key={identity.id} identity={identity} preview={preview} />}
      </RoleGate>
    </AppShell>
  );
}
