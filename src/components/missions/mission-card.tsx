"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, Circle, Clock3, RotateCcw, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StartFocusButton } from "@/components/focus/start-focus-button";
import { MissionForm } from "./mission-form";
import { completeMissionAction, deleteMissionAction, reopenMissionAction, rescheduleMissionAction } from "@/features/missions/mission-actions";
import { CATEGORY_LABELS, PRIORITY_LABELS, type MissionActionResult, type MissionItem } from "@/features/missions/mission-schemas";

export function MissionCard({ mission }: { mission: MissionItem }) {
  const completed = mission.status === "COMPLETED";
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteHeading = useId();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rescheduling, setRescheduling] = useState(false);

  function run(operation: () => Promise<MissionActionResult>, moveToDate = false) {
    if (submitting.current) return;
    submitting.current = true;
    setError("");
    setNotice("");
    startTransition(async () => {
      try {
        const result = await operation();
        if (!result.ok) { setError(result.message); return; }
        deleteDialog.current?.close();
        setRescheduling(false);
        setNotice(result.message);
        if (moveToDate && result.dateKey !== mission.dateKey) router.push(`/week?date=${result.dateKey}`);
        else router.refresh();
      } catch {
        setError("Could not connect. Please try again; no change has been confirmed.");
      } finally {
        submitting.current = false;
      }
    });
  }

  function reschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dateKey = new FormData(event.currentTarget).get("dateKey");
    run(() => rescheduleMissionAction({ id: mission.id, dateKey }), true);
  }

  return (
    <Card className={`p-4 sm:p-5 ${completed ? "border-success/25" : mission.priority === "MUST_DO" ? "border-primary/25" : ""}`}>
      <div className="flex items-start gap-3">
        <button type="button" className={`mission-action size-11 shrink-0 !p-0 ${completed ? "!text-success" : "!text-primary"}`} disabled={pending} aria-label={`${completed ? "Reopen" : "Complete"} mission: ${mission.title}`} onClick={() => run(() => completed ? reopenMissionAction({ id: mission.id }) : completeMissionAction({ id: mission.id }))}>
          {completed ? <Check size={20} aria-hidden="true" /> : <Circle size={20} strokeWidth={1.4} aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <h3 className={`pt-2 text-sm leading-6 font-medium wrap-anywhere ${completed ? "text-success line-through decoration-success/40" : "text-foreground"}`}>{mission.title}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[10px] text-muted">
            <span>{CATEGORY_LABELS[mission.category]}</span>
            <span className="inline-flex items-center gap-1"><Clock3 size={11} aria-hidden="true" /> {mission.estimatedMinutes} min estimated</span>
            <span>{PRIORITY_LABELS[mission.priority]}</span>
            {mission.recovery && <span className="text-success">Recovery</span>}
            <span className={completed ? "text-success" : "text-muted"}>{completed ? "Completed" : "Pending"}</span>
          </div>
          {mission.description && <p className="mt-3 line-clamp-2 text-xs leading-6 wrap-anywhere text-muted">{mission.description}</p>}
          {mission.notes && <details className="mt-3 text-xs text-muted"><summary className="w-fit cursor-pointer rounded py-2">Notes</summary><p className="mt-1 leading-6 whitespace-pre-wrap wrap-anywhere">{mission.notes}</p></details>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <fieldset disabled={pending} className="contents">
          {!completed && <StartFocusButton missionId={mission.id} title={mission.title} />}
          <MissionForm dateKey={mission.dateKey} mission={mission} />
          <button type="button" className="mission-action" onClick={() => { setError(""); setRescheduling(value => !value); }}><CalendarClock size={14} aria-hidden="true" /> Reschedule</button>
          <button type="button" className="mission-action" aria-label={`Delete mission: ${mission.title}`} onClick={() => { setError(""); deleteDialog.current?.showModal(); }}><Trash2 size={14} aria-hidden="true" /> Delete</button>
        </fieldset>
        {completed && <span className="ml-auto flex items-center gap-1.5 text-[11px] text-success"><RotateCcw size={12} aria-hidden="true" /> Click the check to reopen</span>}
      </div>
      {rescheduling && <form onSubmit={reschedule} className="mt-4 flex flex-wrap items-end gap-2 rounded-lg bg-background/60 p-3">
        <label className="field-label min-w-0 flex-1">Move to study date<input name="dateKey" type="date" required defaultValue={mission.dateKey} disabled={pending} /></label>
        <Button type="submit" disabled={pending}>{pending ? "Moving…" : "Move mission"}</Button>
        <button type="button" className="mission-action" disabled={pending} onClick={() => setRescheduling(false)}>Cancel</button>
        <p className="w-full text-[11px] leading-5 text-muted">Asia/Kolkata · The destination’s daily limits still apply.</p>
      </form>}
      {error && <p role="alert" className="mt-3 text-xs leading-6 text-primary">{error}</p>}
      <span role="status" className="sr-only">{notice}</span>
      <dialog ref={deleteDialog} className="mission-dialog max-w-md" aria-labelledby={deleteHeading} onCancel={event => { if (pending) event.preventDefault(); }}>
        <h2 id={deleteHeading} className="text-lg font-medium">Delete this mission?</h2>
        <p className="mt-3 text-sm leading-6 wrap-anywhere text-muted">“{mission.title}” will leave your board and free its daily slot. There is no restore option in the app yet.</p>
        {error && <p role="alert" className="mt-3 text-sm text-primary">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="mission-action" disabled={pending} onClick={() => deleteDialog.current?.close()} autoFocus>Keep mission</button>
          <Button disabled={pending} onClick={() => run(() => deleteMissionAction({ id: mission.id }))}>{pending ? "Deleting…" : "Delete mission"}</Button>
        </div>
      </dialog>
    </Card>
  );
}
