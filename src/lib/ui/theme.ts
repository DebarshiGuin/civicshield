export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "civicshield:theme";
export const CITY_STORAGE_KEY = "civicshield:selected-city";

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

export function resolveTheme(
  mode: ThemeMode,
  prefersDark: boolean
): ResolvedTheme {
  if (mode === "light" || mode === "dark") return mode;
  return prefersDark ? "dark" : "light";
}

export function readStoredTheme(storage?: Pick<Storage, "getItem"> | null): ThemeMode {
  try {
    const store =
      storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return "system";
    const raw = store.getItem(THEME_STORAGE_KEY);
    return isThemeMode(raw) ? raw : "system";
  } catch {
    return "system";
  }
}

export function writeStoredTheme(
  mode: ThemeMode,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null
): boolean {
  try {
    const store =
      storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return false;
    if (mode === "system") {
      store.removeItem(THEME_STORAGE_KEY);
    } else {
      store.setItem(THEME_STORAGE_KEY, mode);
    }
    return true;
  } catch {
    return false;
  }
}

export function readPreferredCity(
  storage?: Pick<Storage, "getItem"> | null
): "durgapur" | "bardhaman" | null {
  try {
    const store =
      storage ?? (typeof window !== "undefined" ? window.sessionStorage : null);
    if (!store) return null;
    const raw = store.getItem(CITY_STORAGE_KEY);
    return raw === "durgapur" || raw === "bardhaman" ? raw : null;
  } catch {
    return null;
  }
}

export function writePreferredCity(
  city: "durgapur" | "bardhaman",
  storage?: Pick<Storage, "setItem"> | null
): void {
  try {
    const store =
      storage ?? (typeof window !== "undefined" ? window.sessionStorage : null);
    if (!store) return;
    store.setItem(CITY_STORAGE_KEY, city);
  } catch {
    // Ignore storage restrictions.
  }
}

export function applyThemeToDocument(
  mode: ThemeMode,
  resolved: ResolvedTheme
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = mode;
  root.style.colorScheme = resolved;
}

/**
 * Tiny pre-paint script executed in <head> so explicit Light/Dark choices
 * and System OS preference apply before first paint with zero flash.
 * Safe when localStorage or matchMedia is unavailable.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var p=document.cookie.match(/(?:^|; *)cs-display=(system|light|dark)-(durgapur|bardhaman)(?:;|$)/);if(p){document.cookie="cs-display=; Max-Age=0; Path=/";if(p[1]==="system")localStorage.removeItem(k);else localStorage.setItem(k,p[1]);if(!location.pathname.endsWith("/report")||!sessionStorage.getItem("civicshield:selected-city"))sessionStorage.setItem("civicshield:selected-city",p[2])}var m=null;try{m=window.localStorage.getItem(k)}catch(e){}if(m!=="light"&&m!=="dark"){m="system"}var d=false;try{d=window.matchMedia("(prefers-color-scheme: dark)").matches}catch(e){}var r=m==="system"?(d?"dark":"light"):m;var el=document.documentElement;el.dataset.theme=r;el.dataset.themeMode=m;el.style.colorScheme=r}catch(e){}})();`;
