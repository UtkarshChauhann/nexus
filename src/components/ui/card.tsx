import type { HTMLAttributes } from "react";

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-xl border border-border bg-surface shadow-[0_4px_24px_rgb(0_0_0/0.06)] ${className}`} {...props} />;
}
