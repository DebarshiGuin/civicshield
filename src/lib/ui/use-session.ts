"use client";

import { useEffect, useState } from "react";
import type { Identity, Role, Result } from "@/lib/contracts";
import { safeApi, sessionExpired } from "@/lib/ui/api";
import { uiIdentities } from "@/fixtures/ui";

const channelName = "civicshield-session";

export function notifySessionChange() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(channelName);
  channel.postMessage("refresh");
  channel.close();
}

export function useSession(preview: boolean, role: Role) {
  const [session, setSession] = useState<Result<Identity> | null>(null);
  const [revision, setRevision] = useState(0);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  function refresh() {
    setSession(null);
    setLogoutError(null);
    setRevision(n => n + 1);
  }

  useEffect(() => {
    if (preview) return;
    let active = true;
    safeApi<Identity>("me").then(result => {
      if (active) setSession(result);
    });
    const expire = (event: Event) => {
      active = false;
      setSession({ error: (event as CustomEvent).detail });
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName);
    if (channel) channel.onmessage = refresh;
    window.addEventListener(sessionExpired, expire);
    window.addEventListener("pageshow", restore);
    return () => {
      active = false;
      channel?.close();
      window.removeEventListener(sessionExpired, expire);
      window.removeEventListener("pageshow", restore);
    };
  }, [preview, revision]);

  async function logout() {
    if (preview) return;
    setLogoutError(null);
    const res = await safeApi<{ signedOut: true }>("session", { method: "DELETE" });
    if ("error" in res) {
      setLogoutError(`${res.error.code}: ${res.error.message}`);
      return;
    }
    notifySessionChange();
    window.location.replace("/login");
  }

  return {
    identity: preview ? uiIdentities[role] : session && "data" in session ? session.data : null,
    loading: !preview && !session,
    error: session && "error" in session ? session.error : null,
    refresh, logout, logoutError,
  };
}
