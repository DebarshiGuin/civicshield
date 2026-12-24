"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogIn, LogOut, Menu, Plus, X } from "lucide-react";
import type { Identity } from "@/lib/contracts";
import { messages } from "@/lib/ui/messages";
import { ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
import { writePreferredCity } from "@/lib/ui/theme";
import type { ReportingAvailability } from "@/lib/ui/reporting";
import { BrandMark } from "@/components/shared/brand-mark";
import { ThemeSelector } from "@/components/shared/theme-selector";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Navigation({
  identity,
  onLogout,
  reportState,
  selectedCity,
}: {
  identity: Identity | null;
  onLogout?: () => void;
  reportState?: ReportingAvailability;
  selectedCity?: "durgapur" | "bardhaman";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const items = identity
    ? identity.role === "citizen"
      ? [
          { href: "/", label: messages.app.mapView },
          { href: "/citizen", label: messages.app.myReports },
          { href: "/citizen/report", label: messages.app.reportHazard },
        ]
      : [
          { href: "/", label: messages.app.mapView },
          {
            href: ROLE_ROUTES[identity.role],
            label: ROLE_LABELS[identity.role],
          },
        ]
    : [{ href: "/", label: messages.app.mapView }];

  const reportDisabled = reportState ? !reportState.canReport : false;
  const reportLabel = reportState?.label ?? messages.app.reportHazard;
  const reportReason = reportState?.reason ?? undefined;
  const reportHref = identity
    ? selectedCity
      ? `/citizen/report?city=${selectedCity}`
      : "/citizen/report"
    : "/login?next=%2Fcitizen%2Freport";

  function handleReportClick() {
    if (selectedCity) writePreferredCity(selectedCity);
    setOpen(false);
  }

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
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-w-0 items-center gap-2 font-semibold tracking-tight text-heading"
        >
          <BrandMark className="h-6 w-6" />
          <span className="truncate">{messages.app.name}</span>
          <span className="hidden rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground lg:inline">
            {messages.app.disclaimerShort}
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {items.map((item) => {
            if (item.href === "/citizen/report" && reportDisabled) {
              return (
                <button
                  key={item.href}
                  type="button"
                  disabled
                  title={reportReason}
                  aria-label={
                    reportReason ? `${reportLabel}: ${reportReason}` : reportLabel
                  }
                  className="cursor-not-allowed rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground opacity-60"
                >
                  {reportLabel}
                </button>
              );
            }
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href === "/citizen/report" ? reportHref : item.href}
                onClick={
                  item.href === "/citizen/report" ? handleReportClick : undefined
                }
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ThemeSelector />
          {identity ? (
            <>
              <div className="text-right text-xs leading-tight">
                <p className="max-w-[140px] truncate font-medium text-foreground">
                  {identity.name}
                </p>
                <p className="text-muted-foreground">
                  {ROLE_LABELS[identity.role]}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                disabled={loggingOut}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {loggingOut ? "Signing out…" : messages.app.signOut}
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {messages.app.signIn}
              </Link>
              {reportDisabled ? (
                <Button
                  size="sm"
                  disabled
                  title={reportReason}
                  aria-label={
                    reportReason ? `${reportLabel}: ${reportReason}` : reportLabel
                  }
                >
                  {reportLabel}
                </Button>
              ) : (
                <Link
                  href={reportHref}
                  onClick={handleReportClick}
                  className={buttonVariants({ size: "sm" })}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {reportLabel}
                </Link>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <ThemeSelector />
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-foreground cursor-pointer"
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
      </div>

      {open && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-border bg-surface px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {items.map((item) => {
              if (item.href === "/citizen/report" && reportDisabled) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    disabled
                    title={reportReason}
                    className="cursor-not-allowed rounded-md px-3 py-2 text-left text-sm font-medium text-muted-foreground opacity-60"
                  >
                    {reportLabel}
                  </button>
                );
              }
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href === "/citizen/report" ? reportHref : item.href}
                  onClick={
                    item.href === "/citizen/report"
                      ? handleReportClick
                      : () => setOpen(false)
                  }
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium",
                    active
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-surface-muted"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
            {identity ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <p className="truncate font-medium text-foreground">
                    {identity.name}
                  </p>
                  <p className="text-muted-foreground">
                    {ROLE_LABELS[identity.role]}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  {messages.app.signOut}
                </Button>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "w-full"
                  )}
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  {messages.app.signIn}
                </Link>
                {reportDisabled ? (
                  <Button
                    size="sm"
                    disabled
                    className="w-full"
                    title={reportReason}
                  >
                    {reportLabel}
                  </Button>
                ) : (
                  <Link
                    href={reportHref}
                    onClick={handleReportClick}
                    className={cn(buttonVariants({ size: "sm" }), "w-full")}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {reportLabel}
                  </Link>
                )}
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
