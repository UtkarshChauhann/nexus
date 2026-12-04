"use client";

import { useId, useRef, useState, useTransition } from "react";
import { MousePointer2 } from "lucide-react";
import type { FocusCaptureContext } from "@/features/focus/focus-schemas";
import { createDistractionAction } from "@/features/distractions/distraction-actions";
import { DISTRACTION_TYPES, type DistractionInput } from "@/features/distractions/distraction-schemas";

export function DistractionPicker({ disabled, prepare }: { disabled: boolean; prepare: () => Promise<FocusCaptureContext | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLTextAreaElement>(null);
  const firstType = useRef<HTMLButtonElement>(null);
  const context = useRef<FocusCaptureContext | null>(null);
  const busy = useRef(false);
  const titleId = useId();
  const [opening, setOpening] = useState(false);
  const [pending, startTransition] = useTransition();
  const [showNote, setShowNote] = useState(false);
  const [showing, setShowing] = useState(false);
  const [attempt, setAttempt] = useState<DistractionInput | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function open() {
    if (busy.current) return;
    busy.current = true; setOpening(true); setError(""); setNotice("");
    try {
      const paused = await prepare();
      if (!paused) { setError("The work interval was not confirmed paused. Recover Focus or try again before capturing."); return; }
      context.current = paused; setShowNote(false); setAttempt(null); dialog.current?.showModal(); firstType.current?.focus(); setShowing(true);
    } finally { busy.current = false; setOpening(false); }
  }
  function save(input: DistractionInput) {
    if (busy.current) return;
    busy.current = true; setError(""); setAttempt(input);
    startTransition(async () => {
      try {
        const result = await createDistractionAction(input);
        if (!result.ok) { setError(result.message); if (!result.uncertain) setAttempt(null); return; }
        dialog.current?.close(); trigger.current?.focus(); setAttempt(null); setNotice(result.message);
      } catch { setError("The response was interrupted. Retry this same save to confirm it before recording another distraction."); }
      finally { busy.current = false; }
    });
  }
  function choose(type: keyof typeof DISTRACTION_TYPES) {
    if (context.current) save({ focus: context.current, requestId: crypto.randomUUID(), type, note: note.current?.value ?? "" });
  }
  return <>
    <button ref={trigger} type="button" className="mission-action !text-primary" disabled={disabled || opening || pending} onClick={() => void open()}><MousePointer2 size={14} aria-hidden="true" />{opening ? "Pausing…" : "I Got Distracted"}</button>
    <span role="status" className={notice ? "w-full text-xs text-muted" : "sr-only"}>{notice}</span>
    {error && !showing && <p role="alert" className="w-full text-xs leading-6 text-primary">{error}</p>}
    <dialog ref={dialog} className="mission-dialog max-w-md" aria-labelledby={titleId} onClose={() => setShowing(false)} onCancel={event => { if (pending) event.preventDefault(); }}>
      <h2 id={titleId} className="text-lg font-medium">What pulled you away?</h2>
      <p className="mt-2 text-xs leading-6 text-muted">Work is paused. Choose one, then resume when ready.</p>
      <fieldset disabled={pending || !!attempt} className="mt-5 grid grid-cols-2 gap-2">
        {Object.entries(DISTRACTION_TYPES).map(([type, label], index) => <button ref={index === 0 ? firstType : undefined} key={type} type="button" autoFocus={index === 0} className="mission-action !justify-start !text-foreground" onClick={() => choose(type as keyof typeof DISTRACTION_TYPES)}>{label}</button>)}
      </fieldset>
      {!showNote ? <button type="button" className="mission-action mt-4" disabled={pending || !!attempt} onClick={() => setShowNote(true)}>Add note</button> : <label className="field-label mt-4">Short note (optional)<textarea ref={note} autoFocus maxLength={500} rows={2} disabled={pending || !!attempt} /></label>}
      {error && <p role="alert" className="mt-4 text-xs leading-6 text-primary">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className="mission-action" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>{attempt && error && <button type="button" className="mission-action !text-primary" disabled={pending} onClick={() => save(attempt)}>Retry save</button>}</div>
    </dialog>
  </>;
}
