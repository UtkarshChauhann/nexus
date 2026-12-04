"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Brand, Navigation, SystemStatus } from "./app-sidebar";

/** Native disclosure: keyboard accessible, in flow, and needs no focus trap or client JS. */
export function MobileNavigation() {
  const pathname = usePathname();
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (details.current) details.current.open = false; }, [pathname]);
  return (
    <div className="border-b border-border bg-surface px-5 py-4 lg:hidden">
      <div className="mb-3"><Brand /></div>
      <details ref={details} className="mobile-navigation" onKeyDown={event => { if (event.key === "Escape" && details.current?.open) { details.current.open = false; details.current.querySelector("summary")?.focus(); } }}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg border border-border bg-elevated px-3 text-sm">
          <span>Navigation <span className="ml-2 text-muted">/ {pathname.startsWith("/settings") ? "Settings" : pathname.startsWith("/analytics") ? "Analytics" : pathname.startsWith("/heatmap") ? "Heatmap" : pathname.startsWith("/reviews") ? "Reviews" : pathname.startsWith("/parking-lot") ? "Parking Lot" : pathname.startsWith("/targets") ? "Targets" : pathname.startsWith("/week") ? "Week" : "Today"}</span></span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="pt-5 pb-2"><Navigation mobile /></div>
      </details>
      <div className="mt-4"><SystemStatus /></div>
    </div>
  );
}
