"use client";

import { useEffect, useState } from "react";
import type { Identity, Result } from "@/lib/contracts";
import { forgetAttempts } from "./attempts";
import { safeApi, sessionExpired, setActiveActor } from "@/lib/ui/api";

const channelName = "civicshield-session";

export function notifySessionChange() {
  if (typeof BroadcastChannel === "undefined") {
    try { localStorage.setItem(channelName, String(Date.now())); } catch { /* Storage blocked */ }
    return;
  }
  const channel = new BroadcastChannel(channelName);
  channel.postMessage("refresh");
  channel.close();
}

export function useSession() {
  const [session, setSession] = useState<Result<Identity> | null>(null);
  const [revision, setRevision] = useState(0);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  function refresh() {
    setActiveActor(null);
    setSession(null);
    setLogoutError(null);
    setRevision((n) => n + 1);
  }

  useEffect(() => {
    let active = true;
    const controller=new AbortController();
    safeApi<Identity>("me",{signal:controller.signal}).then((result) => {
      if (active) {
        setActiveActor("data" in result ? result.data.id : null);
        setSession(result);
      }
    }).catch(error=>{if (!controller.signal.aborted) throw error;});
    const expire = (event: Event) => {
      active = false;
      setActiveActor(null);
      forgetAttempts();
      setSession({ error: (event as CustomEvent).detail });
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(channelName);
    const changed = (event: StorageEvent) => {
      if (event.key === channelName) refresh();
    };
    if (channel) channel.onmessage = refresh;
    else window.addEventListener("storage", changed);
    window.addEventListener(sessionExpired, expire);
    window.addEventListener("pageshow", restore);
    return () => {
      active = false;
      controller.abort();
      channel?.close();
      window.removeEventListener("storage", changed);
      window.removeEventListener(sessionExpired, expire);
      window.removeEventListener("pageshow", restore);
    };
  }, [revision]);

  async function logout() {
    setLogoutError(null);
    const res = await safeApi<{ signedOut: true }>("session", {
      method: "DELETE",
    });
    if ("error" in res) {
      setLogoutError(`${res.error.code}: ${res.error.message}`);
      return false;
    }
    setActiveActor(null);
    forgetAttempts();
    try { sessionStorage.removeItem("civicshield:selected-city"); sessionStorage.removeItem("civicshield.map.filters"); sessionStorage.removeItem("civicshield.region.durgapur"); sessionStorage.removeItem("civicshield.region.bardhaman"); sessionStorage.removeItem("civicshield.zoom.durgapur"); sessionStorage.removeItem("civicshield.zoom.bardhaman"); } catch { /* optional settings */ }
    window.dispatchEvent(new CustomEvent(sessionExpired, {
      detail: {code:"UNAUTHENTICATED",message:"Signed out."},
    }));
    notifySessionChange();
    window.location.replace("/login");
    return true;
  }

  return {
    identity: session && "data" in session ? session.data : null,
    loading: !session,
    error: session && "error" in session ? session.error : null,
    refresh,
    logout,
    logoutError,
  };
}
