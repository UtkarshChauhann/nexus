"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines, CalendarDays, ChartNoAxesCombined, ChevronRight, Crosshair,
  Grid2X2, Layers3, ListChecks, Orbit, PanelTop, Settings2, Target,
} from "lucide-react";

const navigation = [
  { label: "Today", icon: PanelTop, href: "/today" },
  { label: "Week", icon: CalendarDays, href: "/week" },
  { label: "Focus", icon: AudioLines, href: "/focus" },
  { label: "Heatmap", icon: Grid2X2, href: "/heatmap" },
  { label: "Analytics", icon: ChartNoAxesCombined, href: "/analytics" },
  { label: "Placement Targets", icon: Target, href: "/targets" },
  { label: "Parking Lot", icon: Layers3, href: "/parking-lot" },
  { label: "Reviews", icon: ListChecks, href: "/reviews" },
] as const;

export function Brand() {
  return (
    <Link href="/today" aria-label="NEXUS home" className="flex min-h-11 items-center gap-3 rounded-md">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
        <Orbit size={23} strokeWidth={1.5} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-lg leading-6 font-semibold tracking-[0.19em]">NEXUS</span>
        <span className="block font-mono text-[10px] leading-5 tracking-[0.13em] text-muted">PERSONAL MISSION CONTROL</span>
      </span>
    </Link>
  );
}

export function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label={mobile ? "Mobile navigation" : "Main navigation"}>
      <p className="mb-3 px-3 font-mono text-[10px] tracking-[0.15em] text-muted">WORKSPACE</p>
      <ul className="space-y-1">
        {navigation.map((item) => (
          <li key={item.label}>
              <Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} className={`nav-item ${pathname === item.href ? "nav-item-active" : "hover:bg-elevated"}`}>
                <item.icon size={18} strokeWidth={1.6} aria-hidden="true" />
                <span className="flex-1">{item.label}</span>
                {pathname === item.href && <ChevronRight size={14} aria-hidden="true" />}
              </Link>
          </li>
        ))}
      </ul>
      <div className="mt-6 border-t border-border pt-5">
        <Link href="/settings" aria-current={pathname === "/settings" ? "page" : undefined} className={`nav-item ${pathname === "/settings" ? "nav-item-active" : "hover:bg-elevated"}`}>
          <Settings2 size={18} strokeWidth={1.6} aria-hidden="true" />
          <span className="flex-1">Settings</span>
          {pathname === "/settings" && <ChevronRight size={14} aria-hidden="true" />}
        </Link>
      </div>

    </nav>
  );
}

export function SystemStatus() {
  return (
    <div className="flex items-center gap-2 font-mono text-[9px] tracking-[0.12em] text-muted">
      <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
      <span>SYSTEM ONLINE</span>
      <span className="ml-auto text-muted">LOCAL</span>
    </div>
  );
}

export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface/60 px-4 py-7 lg:flex">
      <div className="px-2"><Brand /></div>
      <div className="mt-12 min-h-0 flex-1 overflow-y-auto"><Navigation /></div>
      <div className="mt-5 rounded-lg border border-border bg-background/40 p-3.5">
        <div className="mb-2.5 flex items-center gap-2 text-[11px] text-foreground">
          <Crosshair size={14} className="text-primary" aria-hidden="true" />
          One clear day at a time.
        </div>
        <p className="text-[11px] leading-5 text-muted">A little less noise.<br />A little more forward.</p>
      </div>
      <div className="mx-2 mt-6"><SystemStatus /></div>
    </aside>
  );
}
