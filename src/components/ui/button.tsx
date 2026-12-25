import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 max-w-full rounded-md text-sm font-medium transition-colors disabled:opacity-100 disabled:cursor-not-allowed active:enabled:brightness-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover disabled:border disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100",
        navy: "bg-[var(--sidebar-bg)] text-white hover:opacity-90",
        secondary:
          "bg-muted text-foreground border border-border hover:bg-[var(--secondary-hover)]",
        outline:
          "border border-border bg-surface text-foreground hover:bg-surface-muted hover:border-border-strong",
        ghost: "text-foreground hover:bg-muted",
        destructive:
          "bg-[#b42318] text-white disabled:bg-muted disabled:text-muted-foreground enabled:hover:bg-[#912018]",
        warning:
          "bg-[#b54708] text-white disabled:bg-muted disabled:text-muted-foreground enabled:hover:bg-[#93370d]",
      },
      size: {
        default: "min-h-control px-4 py-2",
        sm: "min-h-compact px-3 py-1.5 text-label",
        lg: "min-h-11 py-2 px-5 text-sm font-semibold",
        icon: "size-compact shrink-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { buttonVariants };
