"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FocusCaptureContext } from "@/features/focus/focus-schemas";
import { createParkingAction, updateParkingAction } from "@/features/parking-lot/parking-actions";
import { PARKING_CATEGORIES, type ParkingItem } from "@/features/parking-lot/parking-schemas";
import { useParkingMutation } from "./use-parking-mutation";

export function ParkingForm({ item, prepare, disabled = false }: { item?: ParkingItem; prepare?: () => Promise<FocusCaptureContext | null>; disabled?: boolean }) {
  const mutation = useParkingMutation();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const context = useRef<FocusCaptureContext | null>(null);
  const requestId = useRef("");
  const openingRef = useRef(false);
  const [opening, setOpening] = useState(false);
  const [openingError, setOpeningError] = useState("");
  const [attempt, setAttempt] = useState<Record<string, unknown> | null>(null);

  async function open() {
    if (openingRef.current) return;
    openingRef.current = true; setOpening(true); setOpeningError(""); mutation.clear();
    try {
      context.current = prepare ? await prepare() : null;
      if (prepare && !context.current) { setOpeningError("The work interval was not confirmed paused. Recover Focus or try again before capturing."); return; }
      requestId.current = crypto.randomUUID(); setAttempt(null); form.current?.reset(); dialog.current?.showModal();
    } finally { openingRef.current = false; setOpening(false); }
  }
  function save(payload: Record<string, unknown>) {
    setAttempt(payload);
    mutation.run(() => item ? updateParkingAction(payload) : createParkingAction(payload), () => { dialog.current?.close(); trigger.current?.focus(); setAttempt(null); }, uncertain => { if (!uncertain) setAttempt(null); });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (attempt) { save(attempt); return; }
    const fields = new FormData(event.currentTarget);
    const values = { title: fields.get("title"), category: prepare ? "OTHER" : fields.get("category") };
    save(item ? { ...values, id: item.id } : { ...values, requestId: requestId.current, ...(context.current ? { focus: context.current } : {}) });
  }
  const label = prepare ? "Park a Thought" : item ? "Edit thought" : "Add thought";
  return <>
    <button ref={trigger} type="button" className={`mission-action ${prepare ? "!text-success" : item ? "" : "!text-primary"}`} disabled={disabled || opening || mutation.pending} onClick={() => void open()} aria-label={item ? `Edit thought: ${item.title}` : undefined}>{prepare ? <Sprout size={14} aria-hidden="true" /> : item ? <Pencil size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}{opening ? "Pausing…" : label}</button>
    <span role="status" className={prepare && mutation.notice ? "w-full text-xs text-muted" : "sr-only"}>{mutation.notice}</span>
    {openingError && <p role="alert" className="w-full text-xs leading-6 text-primary">{openingError}</p>}
    <dialog ref={dialog} className="mission-dialog max-w-md" aria-labelledby={titleId} onCancel={event => { if (mutation.pending) event.preventDefault(); }}>
      <h2 id={titleId} className="text-lg font-medium">{label}</h2>
      <p className="mt-2 text-xs leading-6 text-muted">{prepare ? "Work is paused. Capture it, then return to your mission." : "Capture now. Decide during your weekly review."}</p>
      <form ref={form} className="mt-5" onSubmit={submit}>
        <fieldset disabled={mutation.pending || !!attempt} className="space-y-4">
          <label className="field-label">Thought<input autoFocus name="title" required maxLength={200} defaultValue={item?.title ?? ""} placeholder="Should I learn Kubernetes?" /></label>
          {!prepare && <label className="field-label">Category (optional)<select name="category" defaultValue={item?.category ?? "OTHER"}>{Object.entries(PARKING_CATEGORIES).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>}
        </fieldset>
        {mutation.error && <p role="alert" className="mt-4 text-xs leading-6 text-primary">{mutation.error}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className="mission-action" disabled={mutation.pending} onClick={() => dialog.current?.close()}>Cancel</button><Button type="submit" disabled={mutation.pending}>{mutation.pending ? "Saving…" : attempt && mutation.error ? "Retry save" : item ? "Save changes" : "Park thought"}</Button></div>
      </form>
    </dialog>
  </>;
}
