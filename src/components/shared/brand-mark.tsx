import React from "react";
import { cn } from "@/lib/utils";

/**
 * Original CivicShield geometric mark matching src/app/icon.svg.
 * Crisp at 16px, 24px, and 32px on both light and dark surfaces.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-6 shrink-0", className)}
    >
      <path
        d="M16 2.5L5.5 6.8v8.4c0 6.8 4.4 11.7 10.5 14.3 6.1-2.6 10.5-7.5 10.5-14.3V6.8L16 2.5Z"
        fill="#2864df"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M16 8.5c-2.76 0-5 2.2-5 4.92 0 3.7 5 9.08 5 9.08s5-5.38 5-9.08c0-2.72-2.24-4.92-5-4.92Z"
        fill="#ffffff"
      />
      <circle cx="16" cy="13.4" r="2" fill="#2864df" />
    </svg>
  );
}
