"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { MissionForm } from "./mission-form";
import { dropPendingMissionAction, movePendingMissionAction } from "@/features/missions/mission-actions";
import type { MissionActionResult, MissionItem } from "@/features/missions/mission-schemas";
import { shiftStudyDate } from "@/lib/dates";

export function PendingMissionActions({ mission, today }: { mission: MissionItem; today: string }) {
  const [mode, setMode] = useState<"carry" | "move" | null>(null);
  const [pending, transition] = useTransition(), [error, setError] = useState("");
  const busy = useRef(false), dialog = useRef<HTMLDialogElement>(null), title = useId();
  const router = useRouter();
  let future: string | undefined;
  try { future = shiftStudyDate(mission.dateKey > today ? mission.dateKey : today, 1); } catch { /* Calendar boundary. */ }
  function run(operation: () => Promise<MissionActionResult>) {
    if (busy.current) return;
    busy.current = true; setError("");
    transition(async () => {
      try {
        const result = await operation();
        if (!result.ok) { setError(result.message); return; }
        dialog.current?.close(); setMode(null); router.refresh();
      } catch { setError("The change was not confirmed. Retry to check the saved state."); }
      finally { busy.current = false; }
    });
  }
  function move(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dateKey = new FormData(event.currentTarget).get("dateKey");
    run(() => movePendingMissionAction({ id: mission.id, dateKey, carryForward: mode === "carry" }));
  }
  if (mission.status !== "PENDING") return null;
  return <details className="mt-2 text-xs"><summary className="mission-action w-fit cursor-pointer">Manage pending mission</summary>
    <fieldset disabled={pending} className="mt-3 flex flex-wrap gap-2">
      {future && <button type="button" className="mission-action" onClick={() => { setError(""); setMode("carry"); }}>Carry Forward</button>}
      <button type="button" className="mission-action" onClick={() => { setError(""); setMode("move"); }}>Reschedule</button>
      <MissionForm dateKey={mission.dateKey} replacing={mission} planning />
      <button type="button" className="mission-action" onClick={() => { setError(""); dialog.current?.showModal(); }}>Drop</button>
    </fieldset>
    {mode && <form key={mode} onSubmit={move} className="mt-3 space-y-3 rounded-lg border border-border p-3"><label className="field-label">{mode === "carry" ? "Carry to a future date" : "Move to study date"}<input name="dateKey" type="date" required disabled={pending} defaultValue={mode === "carry" ? future : mission.dateKey} min={mode === "carry" ? future : undefined} /></label><div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending}>Move mission</Button><button type="button" className="mission-action" disabled={pending} onClick={() => setMode(null)}>Cancel</button></div><p className="text-[11px] leading-5 text-muted">Asia/Kolkata · Identity and history are kept. Daily limits still apply.</p></form>}
    {error && <p role="alert" className="mt-3 text-xs leading-6 text-primary">{error}</p>}
    <dialog ref={dialog} className="mission-dialog max-w-md" aria-labelledby={title} onCancel={event => { if (pending) event.preventDefault(); }}><h2 id={title} className="text-lg font-medium">Drop this pending mission?</h2><p className="mt-3 text-sm leading-6 wrap-anywhere text-muted">“{mission.title}” will leave active plans and free its slot. Its historical record is kept. No XP is awarded.</p>{error && <p role="alert" className="mt-3 text-xs text-primary">{error}</p>}<div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className="mission-action" disabled={pending} autoFocus onClick={() => dialog.current?.close()}>Keep mission</button><Button disabled={pending} onClick={() => run(() => dropPendingMissionAction({ id: mission.id }))}>Drop mission</Button></div></dialog>
  </details>;
}
