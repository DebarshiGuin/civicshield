import { useEffect, useEffectEvent } from "react";
import { flushSync } from "react-dom";

// Revoke the old view before a browser can freeze its history snapshot.
// A restored page must start with no approved content and ask the server again.
export function usePublicationVisibility(invalidate: (hidden: boolean) => void) {
  const reset = useEffectEvent(invalidate);
  useEffect(() => {
    function hide() {
      flushSync(() => reset(true));
    }
    function resume() {
      if (!document.hidden) flushSync(() => reset(false));
    }
    function visibility() {
      if (document.hidden) hide();
      else resume();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) resume();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
}
