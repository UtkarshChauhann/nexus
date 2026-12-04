"use client";

import { useId, useRef, type FormEvent } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createTargetAction, updateTargetAction } from "@/features/targets/target-actions";
import { TARGET_PRIORITIES, TARGET_STATUSES, type TargetItem } from "@/features/targets/target-schemas";
import { useTargetMutation } from "./use-target-mutation";

export function TargetForm({ target }: { target?: TargetItem }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const mutation = useTargetMutation();
  function open() { mutation.clear(); form.current?.reset(); dialog.current?.showModal(); }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const input = { company: fields.get("company"), role: fields.get("role"), priority: fields.get("priority"), status: fields.get("status"), expectedDate: fields.get("expectedDate"), notes: fields.get("notes"), isActive: fields.get("isActive") === "on" };
    mutation.run(() => target ? updateTargetAction({ ...input, id: target.id }) : createTargetAction(input), () => dialog.current?.close());
  }
  return <>
    {target ? <button type="button" className="mission-action" onClick={open} aria-label={`Edit target: ${target.company}`}><Pencil size={14} aria-hidden="true" /> Edit target</button> : <Button onClick={open}><Plus size={16} aria-hidden="true" /> Add target</Button>}
    <span role="status" className="sr-only">{mutation.notice}</span>
    <dialog ref={dialog} className="mission-dialog" aria-labelledby={titleId} onCancel={event => { if (mutation.pending) event.preventDefault(); }}>
      <div className="mb-6 flex items-center justify-between gap-3"><h2 id={titleId} className="text-xl font-medium">{target ? "Edit placement target" : "Add placement target"}</h2><button type="button" className="mission-action size-11 !p-0" aria-label="Close target form" disabled={mutation.pending} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button></div>
      <form ref={form} onSubmit={submit}>
        <fieldset disabled={mutation.pending} className="space-y-4">
          <label className="field-label">Company<input name="company" required maxLength={100} defaultValue={target?.company ?? ""} autoFocus placeholder="Company name" /></label>
          <label className="field-label">Role<input name="role" required maxLength={140} defaultValue={target?.role ?? ""} placeholder="Role you are preparing for" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">Priority<select name="priority" defaultValue={target?.priority ?? "MEDIUM"}>{Object.entries(TARGET_PRIORITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="field-label">Target status<select name="status" defaultValue={target?.status ?? "PREPARING"}>{Object.entries(TARGET_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          <label className="field-label">Expected date <span className="text-muted">(optional · Asia/Kolkata)</span><input name="expectedDate" type="date" defaultValue={target?.expectedDate ?? ""} /></label>
          <label className="field-label">Notes <span className="text-muted">(optional)</span><textarea name="notes" rows={3} maxLength={4000} defaultValue={target?.notes ?? ""} /></label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs"><input name="isActive" type="checkbox" defaultChecked={target?.isActive ?? false} className="size-4 accent-primary" /> Make this the active target</label>
          <p className="text-xs leading-5 text-muted">Selecting an active target replaces your previous focus. Assessment stages can be added after saving.</p>
        </fieldset>
        {mutation.error && <p role="alert" className="mt-4 rounded-lg border border-primary/30 p-3 text-sm leading-6 text-primary">{mutation.error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" className="mission-action" disabled={mutation.pending} onClick={() => dialog.current?.close()}>Cancel</button><Button type="submit" disabled={mutation.pending}>{mutation.pending ? "Saving…" : target ? "Save target" : "Create target"}</Button></div>
      </form>
    </dialog>
  </>;
}
