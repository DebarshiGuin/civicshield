"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  applyThemeToDocument,
  readStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  isThemeMode,
  writeStoredTheme,
  type ResolvedTheme,
  type ThemeMode,
} from "@/lib/ui/theme";

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Always start from deterministic server-safe defaults; pre-paint script
  // already styled <html>, and the mount effect reconciles React state cleanly.
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [systemDark, setSystemDark] = useState<boolean>(false);

  useEffect(() => {
    const initialMode = readStoredTheme();
    const initialDark = getSystemPrefersDark();
    const resolved = resolveTheme(initialMode, initialDark);
    applyThemeToDocument(initialMode, resolved);

    // Sync state asynchronously to satisfy React Compiler lint rule.
    const id = window.setTimeout(() => {
      document.documentElement.dataset.interactive = "";
      setModeState(initialMode);
      setSystemDark(initialDark);
    }, 0);

    let media: MediaQueryList | null = null;
    try {
      media = window.matchMedia("(prefers-color-scheme: dark)");
    } catch {
      media = null;
    }

    const onMediaChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
      const currentMode = readStoredTheme();
      if (currentMode === "system") {
        applyThemeToDocument("system", event.matches ? "dark" : "light");
      }
    };

    const onStorageChange = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      const nextMode = isThemeMode(event.newValue) ? event.newValue : "system";
      const prefersDark = getSystemPrefersDark();
      setModeState(nextMode);
      setSystemDark(prefersDark);
      applyThemeToDocument(nextMode, resolveTheme(nextMode, prefersDark));
    };

    media?.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorageChange);

    return () => {
      delete document.documentElement.dataset.interactive;
      window.clearTimeout(id);
      media?.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorageChange);
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    const prefersDark = getSystemPrefersDark();
    const resolved = resolveTheme(next, prefersDark);
    setModeState(next);
    setSystemDark(prefersDark);
    writeStoredTheme(next);
    applyThemeToDocument(next, resolved);
  }, []);

  const resolvedTheme = resolveTheme(mode, systemDark);

  const value = useMemo(
    () => ({ mode, resolvedTheme, setMode }),
    [mode, resolvedTheme, setMode]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      mode: "system",
      resolvedTheme: "light",
      setMode: () => {},
    };
  }
  return ctx;
}
