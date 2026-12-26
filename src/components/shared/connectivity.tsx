"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

function subscribe(change: () => void) {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}

export function Connectivity() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
        .catch(() => { /* The web app also works without worker support. */ });
    }
  }, []);
  return online ? null : (
    <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-[var(--warning-bg)] px-4 py-2 text-sm text-[var(--warning-fg)]">
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      Offline. Keep drafts open. Reconnect and check for a receipt before retrying.
    </div>
  );
}

type InstallEvent = Event & { prompt: () => Promise<unknown> };

export function InstallAction() {
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  useEffect(() => {
    function invite(event: Event) {
      if (!("prompt" in event) || typeof event.prompt !== "function") return;
      event.preventDefault();
      setOffer(event as InstallEvent);
    }
    const clear = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", invite);
    window.addEventListener("appinstalled", clear);
    return () => {
      window.removeEventListener("beforeinstallprompt", invite);
      window.removeEventListener("appinstalled", clear);
    };
  }, []);
  return offer && (
    <Button variant="ghost" size="sm" title="Install CivicShield" onClick={async () => {
      setOffer(null);
      try { await offer.prompt(); } catch { /* The browser can withdraw an offer. */ }
    }}>
      <Download className="size-4" aria-hidden="true" />
      Install
    </Button>
  );
}
