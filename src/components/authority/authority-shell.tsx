"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ClipboardCheck,
  LogOut,
  Map,
  Menu,
  Settings,
  Wrench,
  X,
} from "lucide-react";
import type { Identity, Role } from "@/lib/contracts";
import { ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
import { messages } from "@/lib/ui/messages";
import { useSession } from "@/lib/ui/use-session";
import type { WorkspaceProps } from "@/lib/ui/use-workspace";
import { BrandMark } from "@/components/shared/brand-mark";
import { ThemeSelector } from "@/components/shared/theme-selector";
import { RoleGate } from "@/components/shared/shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ROLE_ICONS: Record<
  Exclude<Role, "citizen">,
  React.ComponentType<{ className?: string }>
> = {
  verifier: ClipboardCheck,
  staff: Wrench,
  supervisor: AlertTriangle,
  admin: Settings,
};

function AuthorityFrame({
  identity,
  onLogout,
  logoutError,
  children,
}: {
  identity: Identity | null;
  onLogout: () => void;
  logoutError: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const drawer = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (!menuOpen) {
      // React can remove the modal before the browser restores focus.
      opener.current?.focus({ preventScroll: true });
      opener.current = null;
      return;
    }
    const dialog = drawer.current;
    if (!dialog) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (wide.matches) setMenuOpen(false); };
    dialog.showModal();
    dialog.querySelector("button")?.focus();
    wide.addEventListener("change", closeOnDesktop);
    return () => {
      wide.removeEventListener("change", closeOnDesktop);
      dialog.close();
    };
  }, [menuOpen]);

  const authorityRole =
    identity && identity.role !== "citizen" ? identity.role : null;

  const sidebarItems = authorityRole
    ? [
        {
          href: ROLE_ROUTES[authorityRole],
          label: `${ROLE_LABELS[authorityRole]} queue`,
          icon: ROLE_ICONS[authorityRole],
        },
        {
          href: "/",
          label: messages.app.mapView,
          icon: Map,
        },
      ]
    : [{ href: "/", label: messages.app.mapView, icon: Map }];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--sidebar-bg)] text-[var(--sidebar-fg)]">
      <div className="flex h-14 items-center justify-between border-b border-[var(--sidebar-border)] px-4">
        <Link
          href={authorityRole ? ROLE_ROUTES[authorityRole] : "/authority"}
          className="inline-flex items-center gap-2 font-semibold tracking-tight text-white"
        >
          <BrandMark className="h-5 w-5" />
          <span className="text-sm">CivicShield Authority</span>
        </Link>
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded text-white/80 hover:bg-white/10 lg:hidden cursor-pointer"
          aria-label="Close navigation drawer"
          onClick={() => setMenuOpen(false)}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Authority navigation" className="flex-1 space-y-1 p-3">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-white/15 text-white"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-[var(--sidebar-border)] p-3">
        <div className="space-y-1">
          <p className="px-1 text-[10px] font-medium uppercase tracking-wider text-white/55">
            {messages.theme.label}
          </p>
          <ThemeSelector variant="sidebar" showLabels />
        </div>

        {identity && (
          <div className="px-1 text-xs">
            <p className="truncate font-medium text-white">{identity.name}</p>
            <p className="text-white/65">{ROLE_LABELS[identity.role]}</p>
          </div>
        )}
        {identity && (
          <Button
            variant="outline"
            size="sm"
            onClick={onLogout}
            className="w-full border-white/20 bg-transparent text-white hover:border-white/30 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {messages.app.signOut}
          </Button>
        )}
        <p className="px-1 text-[10px] leading-snug text-white/55">
          {messages.app.disclaimerShort}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">
        {sidebarContent}
      </aside>

      {menuOpen && (
        <dialog
          ref={drawer}
          onCancel={(event) => {
            event.preventDefault();
            setMenuOpen(false);
          }}
          className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-transparent"
          aria-modal="true"
          aria-label="Authority navigation menu"
        >
          <div className="h-full w-64 max-w-[82vw] overflow-y-auto shadow-lg">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Dismiss navigation drawer"
            className="flex-1 cursor-pointer bg-black/50"
            onClick={() => setMenuOpen(false)}
          />
        </dialog>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-4 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border text-foreground"
              aria-expanded={menuOpen}
              aria-label="Open authority navigation"
              onClick={(event) => {
                opener.current = event.currentTarget;
                setMenuOpen(true);
              }}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <BrandMark className="h-5 w-5" />
            <span className="truncate text-sm font-semibold text-heading">
              CivicShield Authority
            </span>
          </div>
          <div className="flex items-center gap-2">
            {authorityRole && (
              <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                {ROLE_LABELS[authorityRole]}
              </span>
            )}
            <ThemeSelector />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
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
  }) => React.ReactNode;
}) {
  const { identity, loading, error, refresh, logout, logoutError } =
    useSession();
  return (
    <AuthorityFrame
      identity={identity}
      onLogout={logout}
      logoutError={logoutError}
    >
      {children({ identity, loading, error, refresh })}
    </AuthorityFrame>
  );
}
