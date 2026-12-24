import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-lg border border-border bg-surface", className)}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 border-b border-border/80 px-4 py-3.5 sm:px-5",
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn(
        "text-sm font-semibold tracking-tight text-heading sm:text-base",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-xs text-muted-foreground sm:text-sm", className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-4 sm:p-5", className)} {...props} />;
}

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap border",
  {
    variants: {
      variant: {
        neutral: "bg-muted text-foreground border-border",
        info: "bg-[var(--info-bg)] text-[var(--info-fg)] border-[var(--info-border)]",
        success:
          "bg-[var(--success-bg)] text-[var(--success-fg)] border-[var(--success-border)]",
        teal: "bg-[var(--teal-bg)] text-[var(--teal-fg)] border-[var(--teal-border)]",
        warning:
          "bg-[var(--warning-bg)] text-[var(--warning-fg)] border-[var(--warning-border)]",
        danger:
          "bg-[var(--danger-bg)] text-[var(--danger-fg)] border-[var(--danger-border)]",
        purple:
          "bg-[var(--purple-bg)] text-[var(--purple-fg)] border-[var(--purple-border)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
