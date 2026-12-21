import Link from "next/link";
import {
  ShieldCheck,
  MapPin,
  ClipboardCheck,
  Wrench,
  AlertTriangle,
  Settings,
  LogIn,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Badge } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

const workflows = [
  {
    role: "Citizen",
    href: "/citizen?preview=1",
    description:
      "Submit hazard reports with photo evidence, GPS or manual pin, and track ticket timelines, complaints, and reopen requests.",
    icon: MapPin,
  },
  {
    role: "Verifier",
    href: "/verifier?preview=1",
    description:
      "Review pending reports, inspect repair proof independently, and approve or reject reopen requests with required reasons.",
    icon: ClipboardCheck,
  },
  {
    role: "Department Staff",
    href: "/staff?preview=1",
    description:
      "Work department-scoped tickets through acknowledge, start, update, and repair proof upload transitions.",
    icon: Wrench,
  },
  {
    role: "Supervisor",
    href: "/supervisor?preview=1",
    description:
      "Monitor escalated tickets, missed SLA deadlines, citizen complaints, and reassign escalated cases manually.",
    icon: AlertTriangle,
  },
  {
    role: "Administrator",
    href: "/admin?preview=1",
    description:
      "Manage departments, routing rules, deadline rules, manual assignment for unassigned cases, and manual scheduler runs.",
    icon: Settings,
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="inline-flex items-center gap-2 font-semibold tracking-tight text-foreground">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>CivicShield</span>
          </div>
          <Link href="/login" className={buttonVariants({ size: "sm" })}>
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <section className="max-w-3xl">
          <Badge variant="neutral">Academic demonstration · Stage A foundation</Badge>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            CivicShield
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Academic demonstration · Stage A foundation. Geospatial hazard-reporting
            and verification workflow using synthetic data for Durgapur and
            Bardhaman. No municipal or government affiliation is claimed.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed session authentication and scoped read endpoints run on Stage A.
            Workflow write mutations intentionally return HTTP 501 until Stage B
            transaction RPCs are enabled.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in with demo handle
            </Link>
            <Link
              href="/citizen?preview=1"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Open synthetic UI preview
            </Link>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="workspaces-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="workspaces-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Role workspaces
            </h2>
            <p className="text-xs text-muted-foreground">
              Preview links activate synthetic UI data explicitly (no persistence).
            </p>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workflows.map((w) => {
              const Icon = w.icon;
              return (
                <Card key={w.role} className="flex flex-col">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>{w.role}</CardTitle>
                    </div>
                    <CardDescription>{w.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto pt-0">
                    <Link
                      href={w.href}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      Preview {w.role} UI
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface px-4 py-4 text-center text-xs text-muted-foreground">
        CivicShield v0.1 · Academic demonstration only · Synthetic data for Durgapur
        &amp; Bardhaman.
      </footer>
    </div>
  );
}
