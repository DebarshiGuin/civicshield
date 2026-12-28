"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, Upload, X } from "lucide-react";

import { prepareImage } from "@/lib/ui/prepare-image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PhotoInput({
  id,
  label,
  helperText = "Take a clear photo or choose one from your gallery. Avoid faces and licence plates.",
  file,
  onChange,
  onProcessing,
  error,
  disabled,
}: {
  id: string;
  label: string;
  helperText?: string;
  file: File | null;
  onChange: (file: File | null, validationError: string | null) => void;
  onProcessing: (busy: boolean) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const large=useRef<HTMLDialogElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Keep object URLs bound to the accepted File, even when a draft remounts.
  const preview = useRef<HTMLImageElement>(null);
  const enlarged = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (preview.current) {
      preview.current.src = url;
      for (const animation of preview.current.getAnimations?.() ?? []) {
        animation.cancel();
        animation.play();
      }
    }
    if (enlarged.current) enlarged.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const [processing, setProcessing] = useState(false);

  async function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const selected = input.files?.[0];
    if (!selected || processing || disabled) return;
    const source = input === cameraRef.current ? cameraRef : inputRef;
    input.value = "";
    setProcessing(true);
    onProcessing(true);
    try {
      const prepared = await prepareImage(selected);
      if (source.current !== input) return;
      onChange(prepared,null);
    } catch (error) {
      if (source.current === input)
        onChange(file, (error instanceof Error ? error.message : "Cannot prepare this photo.") +
          (file ? " Your previous photo is still attached." : ""));
    } finally {
      if (source.current === input) { setProcessing(false); onProcessing(false); }
    }
  }

  function clear() {
    if (inputRef.current) inputRef.current.value = "";
    onChange(null, null);
  }

  const capture = (
    <Button type="button" variant="outline" size="sm"
      disabled={disabled || processing} onClick={() => cameraRef.current?.click()}>
      <Camera className="size-4" aria-hidden />
      {file ? "Retake photo" : "Take photo"}
    </Button>
  );

  return (
    <div className="space-y-2">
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
        <input ref={cameraRef} id={id + "-camera"} type="file" capture="environment"
          accept="image/jpeg,image/png,image/webp" aria-label="Camera capture"
          onChange={handleSelect} disabled={disabled || processing} hidden />
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleSelect}
          disabled={disabled || processing}
          tabIndex={-1}
          className="sr-only"
          aria-invalid={Boolean(error)}
          aria-describedby={
            file ? undefined : `${id}-help${error ? ` ${id}-error` : ""}`
          }
        />

        {processing && <p role="status">Preparing photo… Keep this page open.</p>}
        {file ? (
          <div className="flex flex-wrap gap-4 sm:items-start">
            <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-md border border-border bg-surface sm:h-36 sm:w-40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={preview}
                alt="Selected photo preview"
                className="photo-preview h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-auto basis-44 space-y-2">
              <div className="text-sm">
                <Button type="button" variant="ghost" onClick={()=>large.current?.showModal()}>Enlarge photo</Button>
                <dialog aria-label="Inspect selected photo" className="m-auto max-w-[95vw] rounded-lg bg-surface p-3 backdrop:bg-black/60" ref={large}>
                  <Button type="button" onClick={()=>large.current?.close()}>Close photo</Button>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img ref={enlarged} className="mt-2 max-h-[78dvh] max-w-full object-contain" alt="Evidence at full size"/>
                </dialog>
              </div>
              <div className="flex flex-wrap gap-2">
                {capture}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || processing}
                  onClick={() => inputRef.current?.click()}
                >
                  Replace photo
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled || processing}
                  onClick={clear}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="motion-enter flex flex-col items-center gap-2 py-2 text-center">
            <ImageIcon
              className="h-5 w-5 text-muted-foreground"
              aria-hidden="true"
            />
            <p id={`${id}-help`} className="text-xs text-muted-foreground">
              {helperText} If the camera is unavailable, choose a saved image.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
            {capture}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || processing}
              aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Choose image
            </Button>
            </div>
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
