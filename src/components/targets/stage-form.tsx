"use client";

import { useId, useRef, type FormEvent } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addStageAction, updateStageAction } from "@/features/targets/target-actions";
import { STAGE_STATUSES, type StageItem } from "@/features/targets/target-schemas";
import { useTargetMutation } from "./use-target-mutation";

export function StageForm({ targetId, stage }: { targetId: string; stage?: StageItem }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const mutation = useTargetMutation();
  function open() { mutation.clear(); form.current?.reset(); dialog.current?.showModal(); }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const input = { placementTargetId: targetId, name: fields.get("name"), status: fields.get("status"), notes: fields.get("notes") };
    mutation.run(() => stage ? updateStageAction({ ...input, id: stage.id }) : addStageAction(input), () => dialog.current?.close());
  }
  return <>
    <button type="button" className="mission-action" onClick={open} aria-label={stage ? `Edit stage: ${stage.name}` : "Add assessment stage"}>{stage ? <Pencil size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}{stage ? "Edit" : "Add stage"}</button>
    <span role="status" className="sr-only">{mutation.notice}</span>
    <dialog ref={dialog} className="mission-dialog" aria-labelledby={titleId} onCancel={event => { if (mutation.pending) event.preventDefault(); }}>
      <h2 id={titleId} className="mb-5 text-xl font-medium">{stage ? "Edit assessment stage" : "Add assessment stage"}</h2>
      <form ref={form} onSubmit={submit}>
        <fieldset disabled={mutation.pending} className="space-y-4">
          <label className="field-label">Stage name<input name="name" required maxLength={140} defaultValue={stage?.name ?? ""} placeholder="e.g. Coding assessment" autoFocus /></label>
          <label className="field-label">Stage status<select name="status" defaultValue={stage?.status ?? "PENDING"}>{Object.entries(STAGE_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="field-label">Stage notes <span className="text-muted">(optional)</span><textarea name="notes" rows={3} maxLength={4000} defaultValue={stage?.notes ?? ""} /></label>
        </fieldset>
        {mutation.error && <p role="alert" className="mt-4 rounded-lg border border-primary/30 p-3 text-sm leading-6 text-primary">{mutation.error}</p>}
        <div className="mt-6 flex justify-end gap-2"><button type="button" className="mission-action" disabled={mutation.pending} onClick={() => dialog.current?.close()}>Cancel</button><Button type="submit" disabled={mutation.pending}>{mutation.pending ? "Saving…" : stage ? "Save stage" : "Create stage"}</Button></div>
      </form>
    </dialog>
  </>;
}
