"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { messages } from "@/lib/ui/messages";
import type { ThemeMode } from "@/lib/ui/theme";
import { useTheme } from "@/components/shared/theme-provider";
import { Button } from "@/components/ui/button";

const OPTIONS: {
  value: ThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "system", label: messages.theme.system, icon: Monitor },
  { value: "light", label: messages.theme.light, icon: Sun },
  { value: "dark", label: messages.theme.dark, icon: Moon },
];

export function ThemeSelector({ inline = false }: { inline?: boolean }) {
  const { mode, setMode } = useTheme();
  const group = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = OPTIONS.find(option => option.value === mode) ?? OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function dismiss() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div ref={root} className="relative"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      {!inline && (
        <Button variant="ghost" ref={trigger} size="sm" aria-expanded={open}
          aria-controls={group} aria-label={"Appearance, " + current.label}
          title="Appearance" onClick={() => setOpen(!open)}>
          <current.icon className="size-5" aria-hidden="true" />
          <ChevronDown className="size-4" aria-hidden="true" />
        </Button>
      )}
      <fieldset id={group} hidden={!inline && !open} inert={!inline && !open}
        className={inline ? "border-t border-border pt-2" :
          "menu-surface absolute right-0 top-full mt-2 w-48 rounded-lg border border-border bg-surface p-1 shadow-lg"}>
        <legend className={inline ? "px-2 text-sm text-muted-foreground" : "sr-only"}>Appearance</legend>
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <label key={value}
            className="relative flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm hover:bg-surface-muted has-checked:bg-selected-bg has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-ring">
            <input type="radio" name={group} value={value} checked={mode === value}
              onChange={() => setMode(value)}
              onKeyDown={event => {
                if (!inline && event.key === "Enter") dismiss();
              }}
              onClick={event => {
                if (!inline && event.detail > 0) dismiss();
              }}
              className="absolute inset-0 size-full cursor-pointer opacity-0" />
            <Icon className="size-4" aria-hidden="true" />
            {label}
            {mode === value && <Check className="ml-auto size-4" aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
