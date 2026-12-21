"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldCheck, Menu, X, LogOut, LogIn } from "lucide-react";
import type { Identity } from "@/lib/contracts";
import { ROLE_LABELS, ROLE_ROUTES, withPreview } from "@/lib/ui/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
}

function getNavItems(identity: Identity | null, preview: boolean): NavItem[] {
  if (preview) {
    return [
      { href: withPreview("/citizen", true), label: "Citizen" },
      { href: withPreview("/citizen/report", true), label: "Report" },
      { href: withPreview("/verifier", true), label: "Verifier" },
      { href: withPreview("/staff", true), label: "Staff" },
      { href: withPreview("/supervisor", true), label: "Supervisor" },
      { href: withPreview("/admin", true), label: "Admin" },
    ];
  }
  if (!identity) {
    return [{ href: "/", label: "Overview" }];
  }
  if (identity.role === "citizen") {
    return [
      { href: "/citizen", label: "My Reports & Tickets" },
      { href: "/citizen/report", label: "Report Hazard" },
    ];
  }
  return [
    { href: ROLE_ROUTES[identity.role], label: `${ROLE_LABELS[identity.role]} Workspace` },
  ];
}

export function Navigation({
  identity,
  preview,
  onLogout,
}: {
  identity: Identity | null;
  preview: boolean;
  onLogout?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const items = getNavItems(identity, preview);

  async function handleLogout() {
    if (!onLogout) {
      router.push("/login");
      return;
    }
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href={withPreview("/", preview)}
          className="inline-flex items-center gap-2 font-semibold tracking-tight text-foreground"
        >
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>CivicShield</span>
          <span className="hidden rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground sm:inline">
            Academic Demo
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {items.map((item) => {
            const baseHref = item.href.split("?")[0];
            const active = pathname === baseHref;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {identity ? (
            <>
              <div className="text-right text-xs leading-tight">
                <p className="font-medium text-foreground">{identity.name}</p>
                <p className="text-muted-foreground">
                  {ROLE_LABELS[identity.role]} · @{identity.handle}
                </p>
              </div>
              {preview ? (
                <Link
                  href="/login"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Exit preview
                </Link>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  {loggingOut ? "Signing out…" : "Sign out"}
                </Button>
              )}
            </>
          ) : (
            <Link
              href="/login"
              className={buttonVariants({ size: "sm" })}
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign in
            </Link>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-foreground md:hidden cursor-pointer"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Menu className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {open && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-border bg-surface px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {items.map((item) => {
              const baseHref = item.href.split("?")[0];
              const active = pathname === baseHref;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium",
                    active
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="mt-3 border-t border-border pt-3">
            {identity ? (
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs">
                  <p className="font-medium text-foreground">{identity.name}</p>
                  <p className="text-muted-foreground">
                    {ROLE_LABELS[identity.role]} · @{identity.handle}
                  </p>
                </div>
                {preview ? (
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Exit preview
                  </Link>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign out
                  </Button>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className={cn(buttonVariants({ size: "sm" }), "w-full")}
              >
                Sign in
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
