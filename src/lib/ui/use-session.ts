"use client";

import { useCallback, useEffect, useState } from "react";
import type { Identity, Role } from "@/lib/contracts";
import { safeApi } from "@/lib/ui/api";
import { uiIdentities } from "@/fixtures/ui";

export interface SessionState {
  identity: Identity | null;
  loading: boolean;
  error: { code: string; message: string } | null;
  refresh: () => Promise<void>;
  logout: () => Promise<{ ok: boolean; message?: string }>;
}

export function useSession(options: {
  preview?: boolean;
  previewRole?: Role;
}): SessionState {
  const { preview = false, previewRole = "citizen" } = options;
  const [identity, setIdentity] = useState<Identity | null>(
    preview ? uiIdentities[previewRole] : null
  );
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null
  );

  const refresh = useCallback(async () => {
    if (preview) {
      setIdentity(uiIdentities[previewRole]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await safeApi<Identity>("me");
    if ("data" in res) {
      setIdentity(res.data);
    } else {
      setIdentity(null);
      setError(res.error);
    }
    setLoading(false);
  }, [preview, previewRole]);

  useEffect(() => {
    if (preview) return;
    let active = true;
    (async () => {
      const res = await safeApi<Identity>("me");
      if (!active) return;
      if ("data" in res) {
        setIdentity(res.data);
        setError(null);
      } else {
        setIdentity(null);
        setError(res.error);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [preview]);

  const logout = useCallback(async () => {
    if (preview) {
      return { ok: true };
    }
    const res = await safeApi<{ signedOut: true }>("session", {
      method: "DELETE",
    });
    if ("data" in res) {
      setIdentity(null);
      setError(null);
      return { ok: true };
    }
    return { ok: false, message: `${res.error.code}: ${res.error.message}` };
  }, [preview]);

  return {
    identity: preview ? uiIdentities[previewRole] : identity,
    loading: preview ? false : loading,
    error: preview ? null : error,
    refresh,
    logout,
  };
}
