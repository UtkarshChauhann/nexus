"use client";

import { useId, useRef } from "react";
import { ArrowDown, ArrowUp, Archive, Check, Crosshair } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { activateTargetAction, archiveTargetAction, initializeStarterAction, reorderStageAction, setStageStatusAction } from "@/features/targets/target-actions";
import { getStageProgress, STAGE_STATUSES, TARGET_PRIORITIES, TARGET_STATUSES, type StageItem, type TargetItem } from "@/features/targets/target-schemas";
import { formatStudyDate } from "@/lib/dates";
import { StageForm } from "./stage-form";
import { TargetForm } from "./target-form";
import { useTargetMutation } from "./use-target-mutation";

function StageRow({ stage, first, last }: { stage: StageItem; first: boolean; last: boolean }) {
  const mutation = useTargetMutation();
  return <li className="border-t border-border py-4">
    <div className="flex flex-wrap items-center gap-3">
      <span className="font-mono text-[10px] text-muted">{String(stage.position).padStart(2, "0")}</span>
      <div className="min-w-0 flex-1"><p className={`text-sm leading-6 wrap-anywhere ${stage.status === "COMPLETED" ? "text-success" : "text-foreground"}`}>{stage.name}</p>{stage.notes && <p className="mt-1 text-xs leading-5 whitespace-pre-wrap wrap-anywhere text-muted">{stage.notes}</p>}</div>
      <fieldset disabled={mutation.pending} className="flex flex-wrap items-center gap-2">
        <select value={stage.status} aria-label={`Status for ${stage.name}`} className="min-h-11 max-w-full rounded-lg border border-border bg-background px-2 text-xs" onChange={event => { const status = event.currentTarget.value; mutation.run(() => setStageStatusAction({ id: stage.id, placementTargetId: stage.placementTargetId, status })); }}>{Object.entries(STAGE_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <StageForm targetId={stage.placementTargetId} stage={stage} />
        <button type="button" className="mission-action size-11 !p-0" disabled={first} aria-label={`Move ${stage.name} up`} onClick={() => mutation.run(() => reorderStageAction({ id: stage.id, placementTargetId: stage.placementTargetId, direction: "UP" }))}><ArrowUp size={14} aria-hidden="true" /></button>
        <button type="button" className="mission-action size-11 !p-0" disabled={last} aria-label={`Move ${stage.name} down`} onClick={() => mutation.run(() => reorderStageAction({ id: stage.id, placementTargetId: stage.placementTargetId, direction: "DOWN" }))}><ArrowDown size={14} aria-hidden="true" /></button>
      </fieldset>
    </div>
    {mutation.error && <p role="alert" className="mt-2 text-xs text-primary">{mutation.error}</p>}<span role="status" className="sr-only">{mutation.notice}</span>
  </li>;
}

export function TargetCard({ target }: { target: TargetItem }) {
  const mutation = useTargetMutation();
  const archiveDialog = useRef<HTMLDialogElement>(null);
  const archiveTitle = useId();
  const progress = getStageProgress(target.stages);
  return <Card className={`min-w-0 p-5 sm:p-6 ${target.isActive ? "border-primary/35" : ""}`}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-medium wrap-anywhere">{target.company}</h2>{target.isActive && <span className="flex items-center gap-1.5 font-mono text-[10px] text-primary"><Crosshair size={12} aria-hidden="true" /> ACTIVE TARGET</span>}</div><p className="mt-2 text-sm wrap-anywhere text-muted">{target.role}</p></div>
      <div className="flex flex-wrap gap-2 font-mono text-[10px] text-muted"><span className="rounded border border-border px-2 py-1.5">{TARGET_PRIORITIES[target.priority]} priority</span><span className="rounded border border-border px-2 py-1.5">{TARGET_STATUSES[target.status]}</span></div>
    </div>
    {target.expectedDate && <p className="mt-3 text-xs text-muted">Expected: <time dateTime={target.expectedDate}>{formatStudyDate(target.expectedDate, { day: "numeric", month: "short", year: "numeric" })}</time></p>}
    {target.notes && <p className="mt-3 text-xs leading-6 whitespace-pre-wrap wrap-anywhere text-muted">{target.notes}</p>}
    <fieldset disabled={mutation.pending} className="mt-5 flex flex-wrap gap-2">
      <TargetForm target={target} />
      <button type="button" className="mission-action" disabled={target.isActive} onClick={() => mutation.run(() => activateTargetAction({ id: target.id }))}><Check size={14} aria-hidden="true" /> {target.isActive ? "Current focus" : "Make active"}</button>
      <button type="button" className="mission-action" onClick={() => { mutation.clear(); archiveDialog.current?.showModal(); }}><Archive size={14} aria-hidden="true" /> Archive</button>
    </fieldset>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-medium">Assessment stages</h3><StageForm targetId={target.id} /></div>
    <p className="mt-3 text-xs text-muted">{progress.completed}/{progress.total} required stages completed{progress.skipped ? ` · ${progress.skipped} skipped` : ""}</p>
    <progress className="mission-progress mt-3 mb-2 h-1 w-full" value={progress.percentage} max={100} aria-label={`${target.company} stage completion`} />
    <ol>{target.stages.map((stage, index) => <StageRow key={stage.id} stage={stage} first={index === 0} last={index === target.stages.length - 1} />)}</ol>
    {!target.stages.length && <p className="mt-4 text-xs leading-6 text-muted">No stages yet. Add the assessments relevant to this role.</p>}
    {mutation.error && <p role="alert" className="mt-4 text-sm text-primary">{mutation.error}</p>}<span role="status" className="sr-only">{mutation.notice}</span>
    <dialog ref={archiveDialog} className="mission-dialog" aria-labelledby={archiveTitle} onCancel={event => { if (mutation.pending) event.preventDefault(); }}>
      <h2 id={archiveTitle} className="text-lg font-medium">Archive {target.company}?</h2><p className="mt-3 text-sm leading-6 text-muted">This target will leave your active list. Its assessment stages and notes will be retained.</p>
      {mutation.error && <p role="alert" className="mt-3 text-sm text-primary">{mutation.error}</p>}
      <div className="mt-6 flex justify-end gap-2"><button type="button" autoFocus className="mission-action" disabled={mutation.pending} onClick={() => archiveDialog.current?.close()}>Keep target</button><Button disabled={mutation.pending} onClick={() => mutation.run(() => archiveTargetAction({ id: target.id }), () => archiveDialog.current?.close())}>{mutation.pending ? "Archiving…" : "Archive target"}</Button></div>
    </dialog>
  </Card>;
}

export function StarterTemplateControl() {
  const mutation = useTargetMutation();
  return <Card className="p-5">
    <div className="flex flex-wrap items-center justify-between gap-4"><div className="max-w-xl"><h2 className="text-sm font-medium">Optional IBM starter</h2><p className="mt-2 text-xs leading-6 text-muted">Associate System Engineer, with your Online Assessment marked complete and four next stages. No date is assumed. Every detail stays editable.</p></div><Button disabled={mutation.pending} onClick={() => mutation.run(() => initializeStarterAction({}))}>{mutation.pending ? "Adding…" : "Add IBM starter"}</Button></div>
    {mutation.error && <p role="alert" className="mt-3 text-xs text-primary">{mutation.error}</p>}<p role="status" className="mt-3 text-xs text-muted">{mutation.notice}</p>
  </Card>;
}
