"use client";

import type { ReactNode } from "react";
import type { Identity, Role } from "@/lib/contracts";
import { useSession } from "@/lib/ui/use-session";
import type { WorkspaceProps } from "@/lib/ui/use-workspace";
import { Navigation } from "@/components/navigation";
import { RoleGate } from "@/components/shared/shell";
import { Alert } from "@/components/ui/alert";

function AuthorityFrame({
  identity,
  loading,
  onLogout,
  logoutError,
  children,
}: {
  identity: Identity | null;
  loading: boolean;
  onLogout: () => void;
  logoutError: string | null;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <div className="sticky top-0 z-30">
        <Navigation loading={loading} identity={identity} onLogout={onLogout} authority />
      </div>
      <main className="mx-auto w-full max-w-[1440px] px-4 py-5 [overflow-wrap:anywhere] sm:px-6 sm:py-7 xl:px-10">
        {logoutError && (
          <div className="mb-4">
            <Alert variant="error" title="Sign-out failed">
              {logoutError}
            </Alert>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

export function AuthorityWorkspace({
  role,
  content: Content,
}: {
  role: Exclude<Role, "citizen">;
  content: React.ComponentType<WorkspaceProps>;
}) {
  const { identity, loading, error, refresh, logout, logoutError } =
    useSession();

  return (
    <AuthorityFrame
      loading={loading}
      identity={identity}
      onLogout={logout}
      logoutError={logoutError}
    >
      <RoleGate
        identity={identity}
        loading={loading}
        error={error}
        requiredRole={role}
        onRetry={refresh}
      >
        {identity && <Content key={identity.id} identity={identity} />}
      </RoleGate>
    </AuthorityFrame>
  );
}

export function AuthorityPortalFrame({
  children,
}: {
  children: (state: {
    identity: Identity | null;
    loading: boolean;
    error: { code: string; message: string } | null;
    refresh: () => void;
  }) => ReactNode;
}) {
  const { identity, loading, error, refresh, logout, logoutError } =
    useSession();
  return (
    <AuthorityFrame
      loading={loading}
      identity={identity}
      onLogout={logout}
      logoutError={logoutError}
    >
      {children({ identity, loading, error, refresh })}
    </AuthorityFrame>
  );
}
