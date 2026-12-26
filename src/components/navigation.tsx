"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CircleUserRound,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  PauseCircle,
  Plus,
  X,
} from "lucide-react";
import type { Identity } from "@/lib/contracts";
import { messages } from "@/lib/ui/messages";
import { ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
import { writePreferredCity } from "@/lib/ui/theme";
import type { ReportingAvailability } from "@/lib/ui/reporting";
import { BrandMark } from "@/components/shared/brand-mark";
import { InstallAction } from "@/components/shared/connectivity";
import { ThemeSelector } from "@/components/shared/theme-selector";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Navigation({
  identity,
  onLogout,
  reportState,
  selectedCity,
  authority = false,
}: {
  identity: Identity | null;
  onLogout?: () => void;
  reportState?: ReportingAvailability;
  selectedCity?: "durgapur" | "bardhaman";
  authority?: boolean;
}) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [open, setOpen] = useState(false);
  const { app } = messages;
  const citizen = identity?.role === "citizen";
  const links: { href: string; label: string; icon: typeof Map }[] = [
    { href: "/", label: app.mapView, icon: Map },
  ];
  if (identity) {
    links.push({
      href: ROLE_ROUTES[identity.role],
      label: citizen
        ? app.myReports
        : ROLE_LABELS[identity.role] + " workspace",
      icon: citizen ? ClipboardList : LayoutDashboard,
    });
  }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const dismiss = () => {
      if (desktop.matches) dialog.current?.close();
    };
    desktop.addEventListener("change", dismiss);
    return () => desktop.removeEventListener("change", dismiss);
  }, []);

  function dismiss() {
    dialog.current?.close();
  }

  async function handleLogout() {
    if (!onLogout || loggingOut) return;
    dismiss();
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  const navigation = (mobile: boolean) => (
    <nav
      aria-label={mobile ? "Mobile navigation" : "Primary navigation"}
      className={
        mobile ? "grid gap-1" : "hidden h-full items-stretch gap-6 lg:flex"
      }
    >
      {links.map(({ href, label, icon: Icon }) => {
        const active =
          pathname === href ||
          (href === "/citizen" && pathname.startsWith("/citizen/tickets/"));
        return (
          <Link
            key={href}
            href={href}
            onClick={dismiss}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 text-sm font-medium transition-colors",
              mobile ? "rounded-md px-3 py-3" : "border-b-2 px-1 pt-0.5",
              active
                ? mobile
                  ? "bg-selected-bg text-primary"
                  : "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-heading",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );

  const reportHref = citizen
    ? "/citizen/report" + (selectedCity ? "?city=" + selectedCity : "")
    : "/login?next=%2Fcitizen%2Freport";
  const reporting =
    !authority &&
    (citizen || !identity) &&
    pathname !== "/login" &&
    pathname !== "/citizen/report" &&
    (reportState && !reportState.canReport ? (
      <Button
        size="sm"
        variant="secondary"
        disabled
        title={reportState.reason ?? undefined}
        aria-label={[reportState.label, reportState.reason]
          .filter(Boolean)
          .join(". ")}
      >
        <PauseCircle className="size-4" aria-hidden="true" />
        {reportState.label}
      </Button>
    ) : (
      <Link
        href={reportHref}
        onClick={() => {
          if (selectedCity) writePreferredCity(selectedCity);
          dismiss();
        }}
        className={buttonVariants({ size: "sm" })}
      >
        <Plus className="size-4" aria-hidden="true" />
        {app.reportHazard}
      </Link>
    ));

  const account = identity ? (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <span
        className="flex min-w-0 items-center gap-2 text-sm font-medium"
        title={identity.name}
      >
        <CircleUserRound
          className="size-5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <span className="max-w-32 truncate">
          {identity.name || ROLE_LABELS[identity.role]}
        </span>
      </span>
      <Button
        variant="ghost"
        size="icon"
        onClick={handleLogout}
        disabled={loggingOut}
        title={app.signOut}
        aria-label={loggingOut ? "Signing out…" : app.signOut}
      >
        <LogOut className="size-4" aria-hidden="true" />
      </Button>
    </div>
  ) : (
    !authority &&
    pathname !== "/login" && (
      <Link
        href="/login"
        onClick={dismiss}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        {app.signIn}
      </Link>
    )
  );

  return (
    <header className="relative z-30 shrink-0 border-b border-border bg-surface">
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:gap-8 lg:px-6 2xl:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-heading">
          <BrandMark className="size-8 sm:size-9" />
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-bold leading-5 tracking-tight">
              {app.name}
            </span>
            <span className="mt-0.5 hidden text-[11px] leading-4 text-muted-foreground sm:block lg:hidden xl:block">
              {app.disclaimerShort}
            </span>
          </span>
        </Link>
        {navigation(false)}
        <div className="ml-auto flex shrink-0 items-center gap-2 lg:gap-4">
          <InstallAction />
          <div className="hidden items-center gap-3 lg:flex">
            <ThemeSelector />
            {(pathname !== "/" || !reportState?.canReport) && reporting}
            {account && (
              <div className="border-l border-border pl-3">{account}</div>
            )}
          </div>
          <Button
            ref={opener}
            size="icon"
            variant="ghost"
            className="lg:hidden"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={authority ? "Open authority navigation" : "Open menu"}
            onClick={() => {
              setOpen(true);
              dialog.current?.showModal();
            }}
          >
            <Menu className="size-5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <dialog
        ref={dialog}
        aria-label={authority ? "Authority navigation menu" : "Navigation menu"}
        className="m-0 ml-auto h-dvh max-h-dvh w-80 max-w-[92vw] bg-surface text-foreground backdrop:bg-black/45"
        onClick={(event) => {
          if (event.target === event.currentTarget) dismiss();
        }}
        onClose={() => {
          setOpen(false);
          opener.current?.focus({ preventScroll: true });
        }}
      >
        <div className="flex min-h-full flex-col gap-4 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex h-16 items-center justify-between border-b border-border">
            <span className="font-semibold">
              {authority ? "Authority navigation" : "Menu"}
            </span>
            <Button
              size="icon"
              variant="ghost"
              onClick={dismiss}
              aria-label="Close navigation drawer"
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
          </div>
          {navigation(true)}
          {reporting}
          <ThemeSelector inline />
          <div className="mt-auto grid gap-4 border-t border-border pt-4">
            {account}
            <p className="text-xs text-muted-foreground">
              {app.disclaimerShort}
            </p>
          </div>
        </div>
      </dialog>
    </header>
  );
}
