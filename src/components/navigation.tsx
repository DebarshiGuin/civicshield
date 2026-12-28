"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Settings,
  UserRound,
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
import { initials, ROLE_LABELS, ROLE_ROUTES } from "@/lib/ui/format";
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
  loading = false,
}: {
  identity: Identity | null;
  onLogout?: () => void;
  reportState?: ReportingAvailability;
  selectedCity?: "durgapur" | "bardhaman";
  authority?: boolean;
  loading?: boolean;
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
    !loading && !authority &&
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

  const account = loading ? (
    <span role="status" className="block h-10 w-28 rounded-md bg-surface-muted">
      <span className="sr-only">Checking account…</span>
    </span>
  ) : identity ? (
    <AccountMenu identity={identity} loggingOut={loggingOut} logout={handleLogout} dismiss={dismiss}/>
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
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:gap-5 xl:gap-8 lg:px-6 2xl:px-8">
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
            {identity?<AccountMenu mobile identity={identity} loggingOut={loggingOut} logout={handleLogout} dismiss={dismiss}/>:account}
            <p className="text-xs text-muted-foreground">
              {app.disclaimerShort}
            </p>
          </div>
        </div>
      </dialog>
    </header>
  );
}

function AccountMenu({identity,loggingOut,logout,mobile=false,dismiss}:{
  identity:Identity;loggingOut:boolean;logout:()=>void;mobile?:boolean;dismiss:()=>void;
}){
  const [expanded,setExpanded]=useState(false);
  const container=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const citizen=identity.role==="citizen";
  const path=citizen?"/citizen":"/authority";
  const pathname = usePathname();
  const style="flex items-center gap-3 rounded-md px-3 py-3 text-sm aria-[current=page]:bg-selected-bg hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
  useEffect(()=>{
    if(!expanded)return;
    container.current?.querySelector("a")?.focus({preventScroll:true});
    function close(e:PointerEvent){if(!container.current?.contains(e.target as Node))setExpanded(false);}
    document.addEventListener("pointerdown",close);
    return ()=>document.removeEventListener("pointerdown",close);
  },[expanded]);
  const avatar=<><span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-selected-bg text-xs text-primary before:content-[attr(data-initials)]" data-initials={initials(identity.name)}/>
    <span className="max-w-24 truncate xl:max-w-40">{identity.name}</span></>;
  function finish(){setExpanded(false);dismiss();}
  return <div ref={container} className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setExpanded(false);}}
    onKeyDown={e=>{
      if(!expanded)return;
      if(e.key==="Escape"){e.preventDefault();setExpanded(false);trigger.current?.focus();}
      if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
        e.preventDefault();
        const items=Array.from(container.current!.querySelectorAll<HTMLElement>("[role=menuitem]"));
        const index=items.indexOf(e.target as HTMLElement);
        items[e.key==="Home"?0:e.key==="End"?items.length-1:(index+(e.key==="ArrowUp"?-1:1)+items.length)%items.length]?.focus();
      }
    }}>
    {mobile?<div className="flex items-center gap-2 px-3 py-2 text-sm font-semibold">{avatar}</div>:
    <Button variant="ghost" className="px-2 aria-expanded:bg-muted" ref={trigger} aria-haspopup="menu" aria-expanded={expanded}
      aria-label={"Account, "+identity.name} onClick={()=>setExpanded(!expanded)}
      onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();setExpanded(true);}}}>
      {avatar}<ChevronDown className="size-4" aria-hidden/></Button>}
    <div hidden={!mobile&&!expanded} inert={!mobile&&!expanded} role={mobile?"group":"menu"} aria-label="Account options"
      className={mobile?"grid":"menu-surface absolute right-0 top-full mt-2 grid w-56 rounded-lg border border-border bg-surface p-1 shadow-lg"}>
      <Link href={path+"/profile"} aria-current={pathname===path+"/profile"?"page":undefined} role={mobile?undefined:"menuitem"} onClick={finish} className={style}><UserRound className="size-4" aria-hidden/>My profile</Link>
      {!mobile&&<Link href={ROLE_ROUTES[identity.role]} role="menuitem" onClick={finish} className={style}>{citizen?<ClipboardList className="size-4" aria-hidden/>:<LayoutDashboard className="size-4" aria-hidden/>}{citizen?"My reports":ROLE_LABELS[identity.role]+" workspace"}</Link>}
      <Link href={path+"/preferences"} aria-current={pathname===path+"/preferences"?"page":undefined} role={mobile?undefined:"menuitem"} onClick={finish} className={style}><Settings className="size-4" aria-hidden/>Preferences</Link>
      <button type="button" disabled={loggingOut} role={mobile?undefined:"menuitem"} className={style+" border-t border-border"} onClick={()=>{finish();logout();}}>
        <LogOut className="size-4" aria-hidden/>{loggingOut?"Signing out…":"Sign out"}</button>
    </div>
  </div>;
}
