"use client";

import { useId, useRef } from "react";
import { Archive, Check, RotateCcw, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { archiveParkingAction, deleteParkingAction, reviewParkingAction } from "@/features/parking-lot/parking-actions";
import { PARKING_CATEGORIES, type ParkingItem } from "@/features/parking-lot/parking-schemas";
import { getStudyDay } from "@/lib/dates";
import { ParkingForm } from "./parking-form";
import { useParkingMutation } from "./use-parking-mutation";

export function ParkingItemCard({ item }: { item: ParkingItem }) {
  const mutation = useParkingMutation();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return <Card className="min-w-0 p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="min-w-0 flex-1 text-base leading-7 font-medium wrap-anywhere">{item.title}</h3><span className={`rounded border border-border px-2 py-1 font-mono text-[9px] ${item.archivedAt ? "text-muted" : item.reviewedAt ? "text-success" : "text-primary"}`}>{item.archivedAt ? "Archived" : item.reviewedAt ? "Reviewed" : "Unreviewed"}</span></div>
    <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] leading-6 text-muted"><span>{PARKING_CATEGORIES[item.category]}</span><time dateTime={item.createdAt}>{getStudyDay(new Date(item.createdAt)).label}</time>{item.sourceFocusSessionId && <span>Captured in Focus</span>}</p>
    <fieldset disabled={mutation.pending} className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
      <ParkingForm item={item} />
      <button type="button" className="mission-action" onClick={() => mutation.run(() => reviewParkingAction({ id: item.id, reviewed: !item.reviewedAt }))}>{item.reviewedAt ? <RotateCcw size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}{item.reviewedAt ? "Mark unreviewed" : "Mark reviewed"}</button>
      <button type="button" className="mission-action" onClick={() => mutation.run(() => archiveParkingAction({ id: item.id, archived: !item.archivedAt }))}><Archive size={14} aria-hidden="true" />{item.archivedAt ? "Unarchive" : "Archive"}</button>
      <button type="button" className="mission-action" aria-label={`Delete thought: ${item.title}`} onClick={() => { mutation.clear(); dialog.current?.showModal(); }}><Trash2 size={14} aria-hidden="true" />Delete</button>
    </fieldset>
    {mutation.error && <p role="alert" className="mt-3 text-xs leading-6 text-primary">{mutation.error}</p>}<span role="status" className="sr-only">{mutation.notice}</span>
    <dialog ref={dialog} className="mission-dialog max-w-md" aria-labelledby={titleId} onCancel={event => { if (mutation.pending) event.preventDefault(); }}>
      <h2 id={titleId} className="text-lg font-medium">Delete this thought?</h2><p className="mt-3 text-sm leading-6 wrap-anywhere text-muted">“{item.title}” will leave the Parking Lot. It is retained in the database; there is no restore control in the app.</p>
      {mutation.error && <p role="alert" className="mt-3 text-xs text-primary">{mutation.error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" autoFocus className="mission-action" disabled={mutation.pending} onClick={() => dialog.current?.close()}>Keep thought</button><Button disabled={mutation.pending} onClick={() => mutation.run(() => deleteParkingAction({ id: item.id }), () => dialog.current?.close())}>{mutation.pending ? "Deleting…" : "Delete thought"}</Button></div>
    </dialog>
  </Card>;
}
