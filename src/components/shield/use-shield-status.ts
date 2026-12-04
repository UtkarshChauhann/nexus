"use client";
import { useCallback, useEffect, useState } from "react";
import { getShieldStatusAction } from "@/features/shield/shield-actions";
import type { ShieldStatus } from "@/features/shield/shield-service";

export function useShieldStatus(initial: ShieldStatus | null = null) {
  const [status, setStatus] = useState(initial);
  const refresh = useCallback(async () => {
    try { const result = await getShieldStatusAction(); setStatus(result.ok ? result.value : null); }
    catch { setStatus(null); }
  }, []);
  useEffect(() => {
    let live = true;
    const check = async () => {
      try { const result = await getShieldStatusAction(); if (live) setStatus(result.ok ? result.value : null); }
      catch { if (live) setStatus(null); }
    };
    const visible = () => { if (document.visibilityState === "visible") void check(); };
    visible();
    const timer = window.setInterval(visible, 15_000);
    document.addEventListener("visibilitychange", visible);
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, []);
  return { status, refresh };
}
