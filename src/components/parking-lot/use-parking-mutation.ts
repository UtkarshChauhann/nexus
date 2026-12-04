"use client";

import { useRef, useState, useTransition } from "react";
import type { ParkingActionResult } from "@/features/parking-lot/parking-schemas";

export function useParkingMutation() {
  const busy = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function clear() { setError(""); setNotice(""); }
  function run(operation: () => Promise<ParkingActionResult>, success?: () => void, failure?: (uncertain: boolean) => void) {
    if (busy.current) return;
    busy.current = true; clear();
    startTransition(async () => {
      try {
        const result = await operation();
        if (!result.ok) { setError(result.message); failure?.(!!result.uncertain); return; }
        // Server Actions already revalidate Parking Lot and stream the updated tree.
        // A second refresh can race a status-filter navigation in the same transition.
        setNotice(result.message); success?.();
      } catch { setError("The response was interrupted. Your entry is kept; retry to confirm the same save."); failure?.(true); }
      finally { busy.current = false; }
    });
  }
  return { pending, error, notice, clear, run };
}
