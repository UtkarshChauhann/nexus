import type { ReactNode } from "react";
import { Crosshair } from "lucide-react";

export function FocusShell({ children, back }: { children: ReactNode; back: ReactNode }) {
  return <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 py-6 outline-none sm:px-10 sm:py-9">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-5">
      <p className="flex items-center gap-2.5 font-mono text-[10px] tracking-[0.15em] text-muted"><Crosshair size={16} className="text-primary" aria-hidden="true" /><span className="font-semibold text-foreground">NEXUS</span><span className="text-border">/</span> FOCUS PROTOCOL</p>
      {back}
    </header>
    <div className="flex flex-1 flex-col justify-center py-10 sm:py-16">{children}</div>
    <footer className="border-t border-border pt-4 text-center font-mono text-[9px] tracking-wide text-muted">ONE MISSION. ONE INTERVAL. YOUR NEXT STEP.</footer>
  </main>;
}
