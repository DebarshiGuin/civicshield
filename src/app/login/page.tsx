"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LogIn, ArrowRight, LogOut } from "lucide-react";
import { notifySessionChange } from "@/lib/ui/use-session";
import { Login, type Identity } from "@/lib/contracts";
import { ROLE_LABELS, ROLE_ROUTES, withPreview } from "@/lib/ui/format";
import { postJson, safeApi } from "@/lib/ui/api";
import { AppShell } from "@/components/shared/shell";
import { ApiErrorBanner, LoadingState } from "@/components/shared/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/alert";

type LoginValues = {
  handle: string;
  secret: string;
};

const DEMO_HANDLES = [
  { handle: "citizen", label: "Citizen (demo)" },
  { handle: "citizen2", label: "Second Citizen" },
  { handle: "verifier", label: "Verifier" },
  { handle: "roads", label: "Staff · Demo Roads" },
  { handle: "drainage", label: "Staff · Demo Drainage" },
  { handle: "supervisor", label: "Supervisor" },
  { handle: "admin", label: "Administrator" },
];

export default function LoginPage() {
  const router = useRouter();
  const [session, setSession] = useState<Identity | null>(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState<{ code: string; message: string } | null>(null);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(Login),
    defaultValues: { handle: "", secret: "" },
  });

  const activeHandle = useWatch({ control, name: "handle" });

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await safeApi<Identity>("me");
      if (!active) return;
      if ("data" in res) {
        setSession(res.data);
      } else if (res.error.code !== "UNAUTHENTICATED") {
        setSessionError(res.error);
      }
      setChecking(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function onSubmit(values: LoginValues) {
    setSessionError(null);
    setSubmitError(null);
    const res = await postJson<Identity>("session", {
      handle: values.handle.trim(),
      secret: values.secret,
    });
    if ("error" in res) {
      setSubmitError(res.error);
      return;
    }
    setValue("secret", "");
    setSession(res.data);
    notifySessionChange();
    router.replace(ROLE_ROUTES[res.data.role]);
  }

  async function handleLogout() {
    const res = await safeApi<{ signedOut: true }>("session", { method: "DELETE" });
    if ("data" in res) {
      notifySessionChange();
      setSession(null);
      setSessionError(null);
    } else {
      setSubmitError(res.error);
    }
  }

  return (
    <AppShell identity={session} preview={false} onLogout={handleLogout}>
      <div className="mx-auto max-w-md space-y-6 py-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Sign in to CivicShield
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter your predefined demo handle and the private shared access
            secret provided for this academic demonstration.
          </p>
        </div>

        {checking ? (
          <LoadingState label="Checking existing session…" />
        ) : session ? (
          <Card>
            <CardHeader>
              <CardTitle>Active session</CardTitle>
              <CardDescription>
                Signed in as <strong>{session.name}</strong> (@{session.handle})
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Link
                href={ROLE_ROUTES[session.role]}
                className={buttonVariants()}
              >
                Open {ROLE_LABELS[session.role]} workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Button variant="outline" onClick={handleLogout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {sessionError && (
          <ApiErrorBanner error={sessionError} context="Demo environment status" />
        )}

        <Card>
          <CardHeader>
            <CardTitle>Demo credentials</CardTitle>
            <CardDescription>
              Access secrets are never stored in browser storage. Role routing is
              determined strictly by the server session response.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              method="post"
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="handle">Handle</Label>
                <Input
                  id="handle"
                  autoComplete="username"
                  placeholder="e.g. citizen, verifier, roads"
                  aria-invalid={Boolean(errors.handle)}
                  aria-describedby={errors.handle ? "handle-error" : undefined}
                  {...register("handle")}
                />
                {errors.handle && (
                  <p id="handle-error" className="text-xs text-danger">
                    {errors.handle.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="secret">Access secret</Label>
                <Input
                  id="secret"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Shared demo access secret"
                  aria-invalid={Boolean(errors.secret)}
                  aria-describedby={errors.secret ? "secret-error" : undefined}
                  {...register("secret")}
                />
                {errors.secret && (
                  <p id="secret-error" className="text-xs text-danger">
                    {errors.secret.message}
                  </p>
                )}
              </div>

              {submitError && (
                <ApiErrorBanner error={submitError} context="Sign-in failed" />
              )}

              <Button type="submit" className="w-full" disabled={checking || isSubmitting}>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {isSubmitting ? "Signing in…" : "Sign in"}
              </Button>
            </form>

            <div className="mt-5 border-t border-border pt-4">
              <p className="text-xs font-medium text-muted-foreground">
                Quick-fill predefined demo handle (secret still required):
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DEMO_HANDLES.map((item) => {
                  const selected = activeHandle.trim() === item.handle;
                  return (
                    <button
                      key={item.handle}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setValue("handle", item.handle, { shouldValidate: true })}
                      className={`rounded border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-primary bg-emerald-50 text-emerald-900"
                          : "border-border bg-muted/60 text-foreground hover:bg-muted"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        <Alert variant="info" title="UI-only preview mode">
          <p>
            If no backend database is configured locally, you can inspect the
            interface with explicitly labeled synthetic data (zero persistence):{" "}
            <Link
              href={withPreview("/citizen", true)}
              className="font-medium underline"
            >
              Open synthetic UI preview
            </Link>
            .
          </p>
        </Alert>
      </div>
    </AppShell>
  );
}
