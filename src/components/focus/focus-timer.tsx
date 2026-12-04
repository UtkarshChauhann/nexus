"use client";

import { useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFocusTime } from "@/features/focus/focus-policy";
import { isFocusOpen, type FocusView } from "@/features/focus/focus-schemas";
import { FocusShell } from "./focus-shell";
import { FocusSummary } from "./focus-summary";
import { useFocusSession } from "./use-focus-session";
import { DistractionPicker } from "@/components/distractions/distraction-picker";
import { ParkingForm } from "@/components/parking-lot/parking-form";
import { ShieldIndicator } from "@/components/shield/shield-indicator";

export function FocusTimer({ initial }: { initial: FocusView }) {
  const focus = useFocusSession(initial);
  const router = useRouter();
  const { session } = focus;
  const endDialog = useRef<HTMLDialogElement>(null);
  const endTitle = useId();
  if (!isFocusOpen(session.status)) return <FocusSummary session={session} />;
  const interval = session.plan[session.currentIntervalIndex];
  const disabled = !focus.ready || focus.pending || !!focus.error;
  const paused = session.status === "PAUSED";
  const recovery = paused && ["STALE", "RECOVERY", "BACKGROUND", "LEFT"].includes(session.pauseReason ?? "");
  const state = !focus.ready ? "RESTORING SAVED STATE" : focus.error ? "RECORDING UNCONFIRMED" : paused ? "PAUSED" : session.status === "READY" ? "INTERVAL SAVED" : interval.kind === "WORK" ? "WORK INTERVAL" : "BREAK INTERVAL";
  async function end() {
    if (await focus.send("end")) endDialog.current?.close();
  }
  return <FocusShell back={<button type="button" className="mission-action" onClick={focus.leave} disabled={!focus.ready || focus.pending}><ArrowLeft size={14} aria-hidden="true" />Today</button>}>
    <section className="mx-auto w-full max-w-2xl text-center" aria-label="Current focus session">
      <p className="font-mono text-[10px] tracking-[0.18em] text-primary">WHAT YOU’RE WORKING ON RIGHT NOW</p>
      <h1 className="mt-5 text-2xl leading-9 font-medium tracking-tight wrap-anywhere sm:text-3xl">{session.missionTitle}</h1>
      <ShieldIndicator disabled={disabled} onConfigure={() => { void focus.send("pause", "LEFT").then(saved => { if (saved) router.push("/focus/shield"); }); }} />
      {session.missionDescription && <p className="mx-auto mt-4 max-w-lg line-clamp-3 text-sm leading-6 wrap-anywhere text-muted">{session.missionDescription}</p>}
      <p role="status" className={`mt-10 font-mono text-[10px] tracking-[0.2em] ${session.status === "READY" ? "text-success" : "text-muted"}`}>{state}</p>
      <p role="timer" aria-label={`${interval.kind === "WORK" ? "Work" : "Break"} time remaining`} aria-live="off" className={`mt-4 font-mono text-[clamp(3.5rem,14vw,7rem)] leading-none font-light tracking-[-0.06em] tabular-nums ${interval.kind === "WORK" ? "text-primary" : "text-foreground"}`}>{formatFocusTime(focus.remainingSeconds)}</p>
      <ol aria-label="Session interval sequence" className="mx-auto mt-9 flex max-w-md gap-2">
        {session.plan.map((item, index) => <li key={index} aria-current={index === session.currentIntervalIndex ? "step" : undefined} className={`min-w-0 flex-1 border-t-2 pt-3 font-mono text-[9px] tracking-wide ${index < session.currentIntervalIndex || index === session.currentIntervalIndex && session.status === "READY" ? "border-success text-success" : index === session.currentIntervalIndex ? "border-primary text-primary" : "border-border text-muted"}`}>{index === 1 ? "BREAK" : `WORK ${index === 0 ? 1 : 2}`}<span className="mt-1 block text-[9px] text-muted">{Math.round(item.seconds / 60)} MIN</span></li>)}
      </ol>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        {session.status === "READY" ? <Button disabled={disabled} onClick={() => void focus.send("next")}><ArrowRight size={16} aria-hidden="true" />{session.currentIntervalIndex === 0 ? "Start break" : "Start work 2"}</Button> : paused ? <Button disabled={disabled} onClick={() => void focus.send("resume")}><Play size={16} aria-hidden="true" />Resume</Button> : <Button disabled={disabled} onClick={() => void focus.send("pause")}><Pause size={16} aria-hidden="true" />Pause</Button>}
        <button type="button" className="mission-action" disabled={disabled} onClick={() => endDialog.current?.showModal()}><Square size={14} aria-hidden="true" />End Session</button>
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Quick capture">
        <DistractionPicker disabled={disabled || interval.kind !== "WORK" || session.status === "READY"} prepare={focus.pauseForCapture} />
        <ParkingForm disabled={disabled || interval.kind !== "WORK" || session.status === "READY"} prepare={focus.pauseForCapture} />
      </div>
      <p className="mt-6 font-mono text-[10px] text-success">{formatFocusTime(session.focusedSeconds)} WORK RECORDED <span className="mx-1 text-border">/</span> {formatFocusTime(session.plannedWorkSeconds)} PLANNED</p>
      {recovery && <p className="mx-auto mt-5 max-w-md text-xs leading-6 text-muted">{session.pauseReason === "STALE" ? "Recording paused after more than two minutes without a confirmed checkpoint, or a clock change. " : "Paused for safe recovery. "}Your acknowledged work is saved. Time since the last confirmed checkpoint was excluded. Resume when you’re ready.</p>}
      {session.status === "READY" && <p className="mt-5 text-xs leading-6 text-muted">This interval is saved. Start the next interval when you’re ready.</p>}
      {focus.overdue && !focus.error && <p role="status" className="mt-5 text-xs leading-6 text-primary">Reconnecting after a long checkpoint gap. The display is held; an unconfirmed gap will not be credited.</p>}
      {focus.error && <div role="alert" className="mt-6 rounded-lg border border-primary/30 p-4 text-sm leading-6 text-primary"><p>{focus.error}</p><button type="button" className="mission-action mt-3" disabled={focus.pending} onClick={focus.recover}>Recover saved session</button></div>}
      <p className="mx-auto mt-7 max-w-md text-xs leading-6 text-muted">Background focus is on. Study in other tabs or apps; keep NEXUS and its local server running. Long sleep or suspension requires recovery.</p>
    </section>
    <dialog ref={endDialog} className="mission-dialog" aria-labelledby={endTitle} onCancel={event => { if (focus.pending) event.preventDefault(); }}>
      <h2 id={endTitle} className="text-lg font-medium">End this focus session?</h2><p className="mt-3 text-sm leading-6 text-muted">Acknowledged work will be kept. The mission will keep its current status.</p>
      {focus.error && <p role="alert" className="mt-3 text-sm text-primary">{focus.error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" autoFocus className="mission-action" disabled={focus.pending} onClick={() => endDialog.current?.close()}>Keep focusing</button><Button disabled={focus.pending} onClick={() => void end()}>{focus.pending ? "Saving…" : "End and save"}</Button></div>
    </dialog>
  </FocusShell>;
}
