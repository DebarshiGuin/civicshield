import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertVariant = "info" | "success" | "warning" | "error";

const styles: Record<AlertVariant, string> = {
  info: "border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-fg)]",
  success:
    "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-fg)]",
  warning:
    "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning-fg)]",
  error:
    "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)]",
};

const icons: Record<AlertVariant, React.ReactNode> = {
  info: <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />,
  success: (
    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
  ),
  warning: (
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
  ),
  error: <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />,
};

export function Alert({
  variant = "info",
  title,
  children,
  className,
  role,
}: {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
  role?: "alert" | "status";
}) {
  return (
    <div
      role={
        role ?? (variant === "error" || variant === "warning" ? "alert" : "status")
      }
      className={cn(
        "flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-sm",
        styles[variant],
        className
      )}
    >
      {icons[variant]}
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <div className="leading-snug break-words">{children}</div>
      </div>
    </div>
  );
}
