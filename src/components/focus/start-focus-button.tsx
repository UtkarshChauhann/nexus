"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { startFocusAction } from "@/features/focus/focus-actions";

export function StartFocusButton({ missionId, title }: { missionId: string; title: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const [error, setError] = useState("");
  const [existing, setExisting] = useState("");
  function start() {
    if (busy.current) return;
    busy.current = true;
    setError(""); setExisting("");
    startTransition(async () => {
      try {
        const result = await startFocusAction({ missionId });
        if (!result.ok) { setError(result.message); return; }
        if (result.conflict) { setError(result.message); setExisting(result.session.id); return; }
        router.push(`/focus?session=${result.session.id}`);
      } catch { setError("Could not confirm the session. Open Focus to check for an existing session before trying again."); }
      finally { busy.current = false; }
    });
  }
  return <>
    <button type="button" className="mission-action !border-primary/25 !text-primary" disabled={pending} onClick={start} aria-label={`Start Focus: ${title}`}><Play size={14} aria-hidden="true" />{pending ? "Opening…" : "Start Focus"}</button>
    {error && <span role="alert" className="w-full text-xs leading-6 text-primary">{error} {existing && <Link className="underline underline-offset-4" href={`/focus?session=${existing}`}>Open existing session</Link>}</span>}
  </>;
}
