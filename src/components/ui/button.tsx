import type { ButtonHTMLAttributes } from "react";

export function Button({ className = "", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/20 px-4 text-sm font-medium text-primary transition-colors enabled:hover:bg-primary/30 disabled:cursor-not-allowed disabled:border-border disabled:bg-elevated disabled:text-muted ${className}`} {...props} />
  );
}
