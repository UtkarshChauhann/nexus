"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { TargetActionResult } from "@/features/targets/target-schemas";

export function useTargetMutation() {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function clear() { setError(""); setNotice(""); }
  function run(operation: () => Promise<TargetActionResult>, onSuccess?: () => void) {
    if (busy.current) return;
    busy.current = true;
    clear();
    startTransition(async () => {
      try {
        const result = await operation();
        if (!result.ok) { setError(result.message); return; }
        setNotice(result.message);
        onSuccess?.();
        router.refresh();
      } catch { setError("The connection was interrupted. Your entries are kept. Please retry."); }
      finally { busy.current = false; }
    });
  }
  return { pending, error, notice, run, clear };
}
