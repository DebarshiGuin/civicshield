"use client";

import React, { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Upload, X } from "lucide-react";
import { formatBytes, validateImageFile } from "@/lib/ui/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PhotoInput({
  id,
  label,
  helperText = "JPEG, PNG, or WebP · Max 3.00 MiB · Synthetic or non-personal photos only.",
  file,
  onChange,
  error,
  disabled,
}: {
  id: string;
  label: string;
  helperText?: string;
  file: File | null;
  onChange: (file: File | null, validationError: string | null) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    if (!selected) {
      setPreviewUrl(null);
      onChange(null, null);
      return;
    }
    const err = validateImageFile(selected);
    if (err) {
      if (inputRef.current) inputRef.current.value = "";
      setPreviewUrl(null);
      onChange(null, err);
      return;
    }
    setPreviewUrl(URL.createObjectURL(selected));
    onChange(selected, null);
  }

  function clear() {
    if (inputRef.current) inputRef.current.value = "";
    setPreviewUrl(null);
    onChange(null, null);
  }

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="text-xs font-medium text-foreground sm:text-sm"
      >
        {label}
      </label>
      <div
        className={cn(
          "rounded-md border border-dashed border-border-strong bg-surface-muted p-4 focus-within:border-primary",
          error && "border-[var(--danger-border)] bg-[var(--danger-bg)]"
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleSelect}
          disabled={disabled}
          tabIndex={-1}
          className="sr-only"
          aria-invalid={Boolean(error)}
          aria-describedby={
            file ? undefined : `${id}-help${error ? ` ${id}-error` : ""}`
          }
        />

        {file && previewUrl ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-md border border-border bg-surface sm:h-28 sm:w-40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected photo preview"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-sm">
                <p className="truncate font-medium text-foreground">
                  {file.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {file.type} · {formatBytes(file.size)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => inputRef.current?.click()}
                >
                  Replace photo
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={clear}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-2 text-center">
            <ImageIcon
              className="h-5 w-5 text-muted-foreground"
              aria-hidden="true"
            />
            <p id={`${id}-help`} className="text-xs text-muted-foreground">
              {helperText}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Choose image
            </Button>
          </div>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
