"use client";

import React, { useId } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { messages } from "@/lib/ui/messages";
import type { ThemeMode } from "@/lib/ui/theme";
import { useTheme } from "@/components/shared/theme-provider";
import { cn } from "@/lib/utils";

const OPTIONS: {
  value: ThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "system", label: messages.theme.system, icon: Monitor },
  { value: "light", label: messages.theme.light, icon: Sun },
  { value: "dark", label: messages.theme.dark, icon: Moon },
];

/**
 * Accessible System / Light / Dark segmented radiogroup.
 * Native radio inputs give built-in arrow-key navigation and screen reader semantics.
 */
export function ThemeSelector() {
  const { mode, setMode } = useTheme();
  const groupId = useId();
  return (
    <fieldset className="inline-flex items-center rounded-md border border-border bg-surface-muted p-0.5">
      <legend className="sr-only">{messages.theme.label}</legend>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const checked = mode === value;
        const inputId = `${groupId}-${value}`;
        return (
          <label
            key={value}
            htmlFor={inputId}
            title={`${messages.theme.label}: ${label}`}
            className={cn(
              "relative inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center gap-1 rounded px-2 text-xs font-medium transition-colors select-none",
              checked
                ? "bg-surface text-heading shadow-panel ring-1 ring-border-strong"
                : "text-muted-foreground hover:text-foreground",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-[var(--ring)]",
            )}
          >
            <input
              id={inputId}
              type="radio"
              name={groupId}
              value={value}
              checked={checked}
              onChange={() => setMode(value)}
              className="sr-only"
              aria-label={label}
            />
            <Icon className="size-4 shrink-0" aria-hidden="true" />
          </label>
        );
      })}
    </fieldset>
  );
}
