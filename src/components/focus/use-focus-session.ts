"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { checkpointFocusAction, endFocusAction, nextFocusAction, pauseFocusAction, recoverFocusAction, resumeFocusAction } from "@/features/focus/focus-actions";
import { focusDisplayAge, MAX_CHECKPOINT_GAP_MS } from "@/features/focus/focus-policy";
import { isFocusOpen, type FocusActionResult, type FocusCaptureContext, type FocusView } from "@/features/focus/focus-schemas";
import { startFocusLifecycle } from "./focus-lifecycle";

type Operation = "checkpoint" | "pause" | "resume" | "next" | "end" | "recover";
type PauseReason = "MANUAL" | "LEFT";

export function useFocusSession(initial: FocusView) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [age, setAge] = useState(0);
  const latest = useRef(initial);
  const owner = useRef<string | null>(null);
  const busy = useRef(false);
  const recovered = useRef(false);
  const failed = useRef(false);
  const baseline = useRef(0);
  const queuedPause = useRef<PauseReason | null>(null);
  const leaving = useRef(false);
  const sendRef = useRef<(operation: Operation, reason?: PauseReason) => Promise<boolean>>(async () => false);

  const send = useCallback(async (operation: Operation, reason: PauseReason = "MANUAL") => {
    if (busy.current) {
      if (operation === "pause") queuedPause.current = reason;
      return false;
    }
    busy.current = true;
    // Controls cannot race a checkpoint already updating the revision.
    setPending(true);
    if (!owner.current) owner.current = crypto.randomUUID();
    const current = latest.current;
    const input = { id: current.id, ownerId: owner.current, revision: current.revision };
    let success = false;
    try {
      const result = await new Promise<FocusActionResult>((resolve, reject) => {
        startTransition(async () => {
          try {
            const actions = { checkpoint: checkpointFocusAction, resume: resumeFocusAction, next: nextFocusAction, end: endFocusAction };
            resolve(await (operation === "recover" ? recoverFocusAction({ id: current.id, ownerId: owner.current }) : operation === "pause" ? pauseFocusAction({ ...input, reason }) : actions[operation](input)));
          } catch (cause) { reject(cause); }
        });
      });
      if (!result.ok) throw new Error(result.message);
      latest.current = result.session;
      baseline.current = Date.now();
      setSession(result.session); setAge(0); setError("");
      failed.current = false;
      if (operation === "recover") { recovered.current = true; setReady(true); }
      success = true;
    } catch (cause) {
      failed.current = true;
      setError(cause instanceof Error ? cause.message : "Could not confirm recording. Recover the session before continuing.");
    } finally {
      busy.current = false; setPending(false);
      const pause = queuedPause.current;
      queuedPause.current = null;
      if (success && pause && latest.current.status === "RUNNING") void sendRef.current("pause", pause);
      else if (success && leaving.current) { leaving.current = false; router.push("/today"); }
    }
    return success;
  }, [router]);

  useEffect(() => { sendRef.current = send; }, [send]);

  useEffect(() => startFocusLifecycle({
    page: document, window,
    state: () => ({ recovered: recovered.current, failed: failed.current, running: latest.current.status === "RUNNING" }),
    send: (operation, reason) => { void sendRef.current(operation, reason); },
    // Predict the display across OS sleep even where performance.now pauses.
    // The server independently validates all elapsed time and ledger credit.
    display: () => { if (recovered.current) setAge(Math.max(0, Date.now() - baseline.current)); },
  }), [initial.id]);

  function recover() {
    if (busy.current) return;
    owner.current = crypto.randomUUID();
    void send("recover");
  }
  function leave() {
    if (failed.current) { setError("Recover the saved session before leaving from this control. Browser close/reload will preserve acknowledged time."); return; }
    if (!isFocusOpen(latest.current.status)) { router.push("/today"); return; }
    leaving.current = true;
    if (busy.current) queuedPause.current = "LEFT";
    else void send("pause", "LEFT");
  }

  async function pauseForCapture(): Promise<FocusCaptureContext | null> {
    if (!await send("pause")) return null;
    const saved = latest.current;
    if (!saved.ownerId || saved.status !== "PAUSED" || saved.plan[saved.currentIntervalIndex].kind !== "WORK" || saved.ownerId !== owner.current) return null;
    return { id: saved.id, ownerId: saved.ownerId, revision: saved.revision };
  }

  const interval = session.plan[session.currentIntervalIndex];
  const displayAge = focusDisplayAge(session, age);
  const predicted = session.status === "RUNNING" && ready && !error ? Math.min(displayAge, MAX_CHECKPOINT_GAP_MS) : 0;
  const remainingSeconds = Math.max(0, Math.ceil((interval.seconds * 1000 - session.intervalElapsedMilliseconds - predicted) / 1000));
  return { session, pending, ready, error, remainingSeconds, overdue: session.status === "RUNNING" && displayAge > MAX_CHECKPOINT_GAP_MS, send, recover, leave, pauseForCapture };
}
