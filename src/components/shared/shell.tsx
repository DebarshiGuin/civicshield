"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn } from "lucide-react";
import type { Identity, Role } from "@/lib/contracts";
import { messages } from "@/lib/ui/messages";
import { ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
import { useSession } from "@/lib/ui/use-session";
import type { WorkspaceProps } from "@/lib/ui/use-workspace";
import { Navigation } from "@/components/navigation";
import { ApiErrorBanner, LoadingState } from "@/components/shared/status";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

export function AppShell({
  identity,
  loading,
  onLogout,
  children,
}: {
  identity: Identity | null;
  loading: boolean;
  onLogout?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="sticky top-0 z-30">
        <Navigation loading={loading} identity={identity} onLogout={onLogout} />
      </div>
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
      <footer className="border-t border-border bg-surface px-4 py-4 text-center text-xs text-muted-foreground">
        {messages.app.disclaimerFull}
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
  const pathname = usePathname();
  if (loading) {
    return <LoadingState label="Verifying session…" />;
  }

  if (error) {
    const isUnauth = error.code === "UNAUTHENTICATED";
    const nextParam = encodeURIComponent(pathname || "/citizen");
    return (
      <div className="space-y-4">
        <ApiErrorBanner
          error={error}
          context={isUnauth ? "Sign-in required" : "Session check failed"}
          onRetry={isUnauth ? undefined : onRetry}
        />
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/login?next=${nextParam}`}
            className={buttonVariants()}
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {messages.auth.googleButton}
          </Link>
          <Link
            href="/"
            className={buttonVariants({ variant: "outline" })}
          >
            Return to public map
          </Link>
        </div>
      </div>
    );
  }

  if (!identity) {
    const nextParam = encodeURIComponent(pathname || "/citizen");
    return (
      <Alert variant="warning" title="Sign-in required">
        <p>{messages.auth.subtitle}</p>
        <div className="mt-3">
          <Link
            href={`/login?next=${nextParam}`}
            className={buttonVariants({ size: "sm" })}
          >
            {messages.auth.googleButton}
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
      <Alert variant="error" title="Access restricted">
        <p>
          You are signed in as{" "}
          <strong>{ROLE_LABELS[identity.role]}</strong>. This workspace is
          restricted to{" "}
          <strong>
            {allowedRoles.map((r) => ROLE_LABELS[r]).join(" / ")}
          </strong>
          . Server access controls remain authoritative.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href={
              identity.role === "citizen" ? "/citizen" : ROLE_ROUTES[identity.role]
            }
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Go to {ROLE_LABELS[identity.role]} workspace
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

  return <>{children}</>;
}

type WorkspaceOptions = {
  role: Role;
  content: React.ComponentType<WorkspaceProps>;
};

export function Workspace({ role, content: Content }: WorkspaceOptions) {
  const { identity, loading, error, refresh, logout, logoutError } =
    useSession();
  return (
    <AppShell loading={loading} identity={identity} onLogout={logout}>
      {logoutError && (
        <div className="mb-4">
          <Alert variant="error" title="Sign-out failed">
            {logoutError}
          </Alert>
        </div>
      )}
      <RoleGate
        identity={identity}
        loading={loading}
        error={error}
        requiredRole={role}
        onRetry={refresh}
      >
        {identity && <Content key={identity.id} identity={identity} />}
      </RoleGate>
    </AppShell>
  );
}
