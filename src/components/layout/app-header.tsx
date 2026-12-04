"use client";

import { ChevronRight, HardDrive, PanelLeft } from "lucide-react";
import { usePathname } from "next/navigation";

export function AppHeader() {
  const pathname = usePathname();
  const page = pathname.startsWith("/analytics") ? "Analytics" : pathname.startsWith("/heatmap") ? "Heatmap" : pathname.startsWith("/reviews") ? "Reviews" : pathname.startsWith("/parking-lot") ? "Parking Lot" : pathname.startsWith("/targets") ? "Placement Targets" : pathname.startsWith("/week") ? "Week" : "Today";
  return (
    <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3 sm:px-9 xl:px-14">
      <div className="flex items-center gap-3 text-xs">
        <PanelLeft size={16} className="text-muted" aria-hidden="true" />
        <span className="text-muted">Workspace</span>
        <ChevronRight size={12} className="text-muted" aria-hidden="true" />
        <span>{page}</span>
      </div>
      <span className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 font-mono text-[9px] tracking-wide text-muted">
        <HardDrive size={12} aria-hidden="true" /> LOCAL WORKSPACE
      </span>
    </header>
  );
}
