"use client";
import { Shield } from "lucide-react";
import { useShieldStatus } from "./use-shield-status";

export function ShieldIndicator({ onConfigure, disabled }: { onConfigure: () => void; disabled: boolean }) {
  const { status } = useShieldStatus();
  return <button type="button" onClick={onConfigure} disabled={disabled} className={`mx-auto mt-4 flex min-h-11 w-fit items-center gap-2 rounded px-2 font-mono text-[9px] disabled:cursor-wait ${status?.active ? "text-success" : "text-muted"}`} aria-label="Focus Shield status and configuration">
    <Shield size={12} aria-hidden="true" /> FOCUS SHIELD · {status ? status.protection.toUpperCase() : "PROTECTION UNCONFIRMED"}
  </button>;
}
