"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createMissionAction, replacePendingMissionAction, updateMissionAction } from "@/features/missions/mission-actions";
import { CATEGORY_LABELS, type MissionItem } from "@/features/missions/mission-schemas";

export function MissionForm({ dateKey, mission, replacing, planning = false, slots }: {
  dateKey: string;
  mission?: MissionItem;
  replacing?: MissionItem;
  planning?: boolean;
  slots?: { mustDoTotal: number; optionalTotal: number };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const replacementRequestId = useRef<string | null>(null);
  const headingId = useId();
  const errorId = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [selectedDate, setSelectedDate] = useState(mission?.dateKey ?? dateKey);
  const [notice, setNotice] = useState("");
  const router = useRouter();

  function open() {
    if (replacing && !replacementRequestId.current) replacementRequestId.current = crypto.randomUUID();
    setError("");
    setFieldErrors({});
    setNotice("");
    setSelectedDate(mission?.dateKey ?? dateKey);
    form.current?.reset();
    dialog.current?.showModal();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const fields = new FormData(event.currentTarget);
    const input = {
      title: fields.get("title"),
      category: fields.get("category"),
      priority: fields.get("priority"),
      estimatedMinutes: Number(fields.get("estimatedMinutes")),
      dateKey: fields.get("dateKey"),
      description: fields.get("description"),
      notes: fields.get("notes"),
    };
    setError("");
    setFieldErrors({});
    startTransition(async () => {
      try {
        const result = mission
          ? await updateMissionAction({ ...input, id: mission.id })
          : replacing ? await replacePendingMissionAction({ id: replacing.id, requestId: replacementRequestId.current, mission: input }) : await createMissionAction(input);
        if (!result.ok) {
          setError(result.message);
          setFieldErrors(result.fieldErrors ?? {});
          return;
        }
        dialog.current?.close();
        setNotice(result.message);
        if (result.dateKey !== dateKey) router.push(`/week?date=${result.dateKey}${planning ? "&plan=1" : ""}`);
        else router.refresh();
      } catch {
        setError("The connection was interrupted. Your entries are kept. Please try again.");
      } finally {
        submitting.current = false;
      }
    });
  }

  function validation(name: string) {
    return { "aria-invalid": !!fieldErrors[name], "aria-describedby": fieldErrors[name] ? errorId : undefined };
  }

  return (
    <>
      {replacing ? <button type="button" className="mission-action" onClick={open} aria-label={`Replace mission: ${replacing.title}`}>Replace</button> : mission ? (
        <button type="button" className="mission-action" onClick={open} aria-label={`Edit mission: ${mission.title}`}><Pencil size={14} aria-hidden="true" /> Edit</button>
      ) : (
        <Button onClick={open}><Plus size={16} aria-hidden="true" /> Add Mission</Button>
      )}
      <span role="status" className="sr-only">{notice}</span>
      <dialog ref={dialog} className="mission-dialog" aria-labelledby={headingId} onCancel={event => { if (pending) event.preventDefault(); }}>
        <div className="mb-6 flex items-center justify-between gap-3">
          <div><p className="mb-1 font-mono text-[10px] tracking-wider text-primary">ONE CLEAR NEXT STEP</p><h2 id={headingId} className="text-xl font-medium">{replacing ? "Replace pending mission" : mission ? "Edit mission" : "Add a mission"}</h2></div>
          <button type="button" className="mission-action size-11 !p-0" aria-label="Close mission form" disabled={pending} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </div>
        {replacing && <p className="mb-5 rounded-lg border border-border p-3 text-sm leading-6 wrap-anywhere text-muted">Replacing “{replacing.title}”. The original will be dropped only if the new mission can be saved. Its focus and recovery history stay intact.</p>}
        <form ref={form} onSubmit={submit}>
          <fieldset disabled={pending} className="space-y-4">
            <label className="field-label">Title <span className="text-muted">(required)</span>
              <input name="title" defaultValue={mission?.title ?? ""} placeholder="Revise Arrays and solve Two Sum" required maxLength={120} autoFocus {...validation("title")} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field-label">Category
                <select name="category" defaultValue={mission?.category ?? replacing?.category ?? "DSA"} {...validation("category")}>{Object.entries(CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
              </label>
              <label className="field-label">Priority
                <select name="priority" defaultValue={mission?.priority ?? replacing?.priority ?? "MUST_DO"} {...validation("priority")}><option value="MUST_DO">Must-Do</option><option value="OPTIONAL">Optional</option></select>
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field-label">Estimated duration <span className="text-muted">(minutes)</span>
                <input name="estimatedMinutes" type="number" inputMode="numeric" min={1} max={480} step={1} required defaultValue={mission?.estimatedMinutes ?? 20} {...validation("estimatedMinutes")} />
              </label>
              <label className="field-label">Study date <span className="text-muted">(Asia/Kolkata)</span>
                <input name="dateKey" type="date" required value={selectedDate} onChange={event => setSelectedDate(event.target.value)} {...validation("dateKey")} />
              </label>
            </div>
            <label className="field-label">Description <span className="text-muted">(optional)</span>
              <textarea name="description" rows={2} maxLength={2000} defaultValue={mission?.description ?? ""} placeholder="What will a useful outcome look like?" {...validation("description")} />
            </label>
            <label className="field-label">Notes <span className="text-muted">(optional)</span>
              <textarea name="notes" rows={2} maxLength={4000} defaultValue={mission?.notes ?? ""} placeholder="Resources, links, or reminders for this mission" {...validation("notes")} />
            </label>
          </fieldset>
          <p className="mt-4 text-xs leading-5 text-muted">
            {slots && selectedDate === dateKey
              ? `Slots on ${dateKey}: Must-Do ${slots.mustDoTotal} of 3 used · Optional ${slots.optionalTotal} of 2 used.`
              : "Up to 3 Must-Do and 2 Optional missions per date. Capacity is checked when you save."}
            {mission ? " This mission is included in its current day’s slots." : ""}
          </p>
          {error && <div id={errorId} role="alert" className="mt-4 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm leading-6"><p>{error}</p>{Object.keys(fieldErrors).length > 1 && <ul className="mt-1 list-inside list-disc">{Object.values(fieldErrors).flat().map((message, index) => <li key={index}>{message}</li>)}</ul>}</div>}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" className="mission-action" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : replacing ? "Replace mission" : mission ? "Save changes" : "Create mission"}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
