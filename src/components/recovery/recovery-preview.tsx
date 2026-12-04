"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, getMissionProgress } from "@/features/missions/mission-schemas";
import { activateRecoveryAction, previewRecoveryAction } from "@/features/recovery/recovery-actions";
import type { RecoveryDraft, RecoveryPreview as Preview } from "@/features/recovery/recovery-schemas";

export function RecoveryPreview() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const guard = useRef(false);
  const heading = useId();
  const [pending, transition] = useTransition();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drafts, setDrafts] = useState<RecoveryDraft[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [replaceIds, setReplaceIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState<Record<string, unknown> | null>(null);

  function open() {
    if (guard.current) return;
    guard.current = true; setError(""); setPreview(null);
    transition(async () => {
      try {
        const result = await previewRecoveryAction();
        if (!result.ok) { setError(result.message); return; }
        setPreview(result.preview); setDrafts(result.preview.defaults); setReplaceIds([]); setAttempt(null);
        const free = Math.max(0, 3 - getMissionProgress(result.preview.missions).mustDoTotal);
        setSelected(result.preview.defaults.map((_, index) => index).slice(0, free));
        dialog.current?.showModal();
      } catch { setError("Could not load the recovery preview. Try again; nothing has changed."); }
      finally { guard.current = false; }
    });
  }
  function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || guard.current) return;
    const payload = attempt ?? { dateKey: preview.dateKey, expectedVersion: preview.expectedVersion, replaceIds,
      missions: drafts.filter((_, index) => selected.includes(index)) };
    guard.current = true; setError(""); setAttempt(payload);
    transition(async () => {
      try {
        const result = await activateRecoveryAction(payload);
        if (!result.ok) { setError(result.message); if (!result.uncertain) setAttempt(null); return; }
        setNotice(result.message); dialog.current?.close(); trigger.current?.focus();
      } catch { setError("Activation was not confirmed. Retry the same activation safely, or reload Today."); }
      finally { guard.current = false; }
    });
  }
  const progress = getMissionProgress(preview?.missions ?? []);
  const replacedMustDo = preview?.missions.filter(mission => replaceIds.includes(mission.id) && mission.priority === "MUST_DO").length ?? 0;
  const available = Math.max(0, 3 - progress.mustDoTotal + replacedMustDo);
  const conflict = !!preview?.openMissionId && replaceIds.includes(preview.openMissionId);
  const minutes = drafts.reduce((total, draft, index) => total + (selected.includes(index) ? draft.estimatedMinutes : 0), 0);
  function changeDraft(index: number, fields: Partial<RecoveryDraft>) {
    setDrafts(current => current.map((draft, position) => position === index ? { ...draft, ...fields } : draft));
  }
  return <>
    <button ref={trigger} type="button" className="mission-action !text-success" disabled={pending} onClick={open}><Sprout size={14} aria-hidden="true" />{pending && !preview ? "Loading…" : "Save My Day"}</button>
    <span role="status" className="sr-only">{notice}</span>
    {error && !preview && <p role="alert" className="text-xs leading-6 text-primary">{error}</p>}
    <dialog ref={dialog} className="mission-dialog" aria-labelledby={heading} onClose={() => setPreview(null)} onCancel={event => { if (pending) event.preventDefault(); }}>
      <h2 id={heading} className="text-xl font-medium">Save My Day</h2>
      <p className="mt-2 text-sm leading-6 text-muted">The day isn’t over. Start with one small win.</p>
      {preview && <form onSubmit={activate} className="mt-5 space-y-5">
        <p className="font-mono text-[10px] text-muted">{preview.dateKey} · Asia/Kolkata{preview.target && <span className="mt-2 block wrap-anywhere">Preparing for {preview.target}</span>}</p>
        <div className="rounded-lg border border-border p-3 text-xs leading-6 text-muted">
          <p>{progress.mustDoCompleted} Must-Do and {progress.optionalCompleted} Optional completed. Completed work and XP stay intact.</p>
          <p><strong className="text-foreground">{available} Must-Do slots</strong> available after your selected replacements · {Math.max(0, 2 - progress.optionalTotal + (preview.missions.filter(mission => replaceIds.includes(mission.id) && mission.priority === "OPTIONAL").length))} Optional slots.</p>
          {!!progress.overallCompleted && <ul className="mt-2 list-inside list-disc">{preview.missions.filter(mission => mission.status === "COMPLETED").map(mission => <li key={mission.id} className="wrap-anywhere text-success">{mission.title}</li>)}</ul>}
        </div>
        {progress.mustDoCompleted === 3 && <p className="text-sm leading-6 text-success">You’ve already completed today’s essential mission capacity. No additional Must-Do missions can be created.</p>}
        <fieldset disabled={pending || !!attempt}>
          <legend className="mb-2 text-sm font-medium">Pending missions to replace</legend>
          <p className="mb-2 text-xs leading-6 text-muted">Nothing is selected automatically. Replaced missions keep their original date and recovery history; they leave the active board. Optional replacements do not free Must-Do slots.</p>
          {!preview.missions.some(mission => mission.status === "PENDING") && <p className="text-xs text-muted">No pending missions to replace.</p>}
          {preview.missions.filter(mission => mission.status === "PENDING").map(mission => <label key={mission.id} className="flex min-h-11 items-start gap-3 py-2 text-xs leading-6"><input type="checkbox" className="mt-1.5 size-4 shrink-0 accent-primary" checked={replaceIds.includes(mission.id)} onChange={event => setReplaceIds(current => event.target.checked ? [...current, mission.id] : current.filter(id => id !== mission.id))} /><span className="min-w-0 wrap-anywhere">{mission.title}<span className="block text-muted">{mission.priority === "MUST_DO" ? "Must-Do" : "Optional"}{mission.id === preview.openMissionId ? " · Open Focus session — resolve before replacing" : ""}</span></span></label>)}
        </fieldset>
        {conflict && <p role="alert" className="text-xs leading-6 text-primary">A selected mission has an open session. <Link href="/focus" className="underline">Resolve it in Focus</Link> before replacing it.</p>}
        <fieldset disabled={pending || !!attempt} className="space-y-3">
          <legend className="mb-2 text-sm font-medium">Choose your recovery missions</legend>
          {drafts.map((draft, index) => <div key={index} className="rounded-lg border border-border p-3">
            <label className="mb-3 flex min-h-11 items-center gap-3 text-xs"><input type="checkbox" className="size-4 accent-primary" checked={selected.includes(index)} onChange={event => setSelected(current => event.target.checked ? [...current, index] : current.filter(value => value !== index))} /> Include mission {index + 1}</label>
            {selected.includes(index) ? <fieldset className="space-y-3">
              <label className="field-label">Title<input required maxLength={120} value={draft.title} onChange={event => changeDraft(index, { title: event.target.value })} /></label>
              <div className="grid gap-3 sm:grid-cols-[1fr_120px]"><label className="field-label">Category<select value={draft.category} onChange={event => changeDraft(index, { category: event.target.value as RecoveryDraft["category"] })}>{Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="field-label">Minutes<input type="number" required min={1} max={480} value={draft.estimatedMinutes || ""} onChange={event => changeDraft(index, { estimatedMinutes: Number(event.target.value) })} /></label></div>
            </fieldset> : <p className="text-xs leading-6 wrap-anywhere text-muted">{draft.title} · {draft.estimatedMinutes} min</p>}
          </div>)}
        </fieldset>
        <p className="text-xs leading-6 text-muted"><strong className="text-foreground">{selected.length} Must-Do missions · {minutes} min estimated</strong><br />{replaceIds.length} pending missions will be replaced. All other missions stay. Nothing moves to tomorrow. Activation awards no XP and starts no timer. One activation per study date.</p>
        {selected.length > available && <p role="alert" className="text-xs leading-6 text-primary">Choose fewer recovery missions or explicitly replace pending Must-Do missions to make room.</p>}
        {error && <p role="alert" className="text-xs leading-6 text-primary">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><button autoFocus type="button" className="mission-action" disabled={pending} onClick={() => { dialog.current?.close(); setPreview(null); }}>Cancel</button><Button type="submit" disabled={pending || conflict || !selected.length || selected.length > available}>{pending ? "Activating…" : attempt && error ? "Retry activation" : "Confirm recovery plan"}</Button></div>
      </form>}
    </dialog>
  </>;
}
