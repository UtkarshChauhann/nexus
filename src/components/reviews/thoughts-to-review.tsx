"use client";

import Link from "next/link";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { archiveParkingAction, reviewParkingAction } from "@/features/parking-lot/parking-actions";
import type { ParkingItem } from "@/features/parking-lot/parking-schemas";
import { useParkingMutation } from "@/components/parking-lot/use-parking-mutation";

export function ThoughtsToReview({ items }: { items: ParkingItem[] }) {
  const mutation = useParkingMutation(), [later, setLater] = useState<string[]>([]);
  const remaining = items.filter(item => !later.includes(item.id)), visible = remaining.slice(0, 10);
  return <Card className="mt-6 p-5 sm:p-6"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-base font-medium">Thoughts to Review</h2><Link href="/parking-lot" className="mission-action">Open Parking Lot</Link></div><p className="mt-2 text-xs leading-6 text-muted">Existing unreviewed thoughts, ten at a time. Leave for Later hides an item only in this review view; it stays unreviewed and returns when you reopen it.</p>
    <ul className="mt-5 space-y-5">{visible.map(item => <li key={item.id} className="border-t border-border pt-4"><h3 className="text-sm leading-6 wrap-anywhere">{item.title}</h3><fieldset disabled={mutation.pending} className="mt-3 flex flex-wrap gap-2"><button type="button" className="mission-action" onClick={() => mutation.run(() => reviewParkingAction({ id: item.id, reviewed: true }))}>Mark Reviewed</button><button type="button" className="mission-action" onClick={() => mutation.run(() => archiveParkingAction({ id: item.id, archived: true }))}>Archive</button><button type="button" className="mission-action" onClick={() => setLater(ids => [...ids, item.id])}>Leave for Later</button></fieldset></li>)}</ul>
    {!visible.length && <p className="mt-4 text-xs leading-6 text-muted">No more thoughts to review here. Parked thoughts aren’t converted into missions automatically.</p>}
    {remaining.length > 10 && <p className="mt-4 text-xs text-muted">{remaining.length} thoughts remaining. Review these or open the full Parking Lot.</p>}
    {mutation.error && <p role="alert" className="mt-3 text-xs text-primary">{mutation.error}</p>}<span role="status" className="sr-only">{mutation.notice}{later.length ? ` ${later.length} left unreviewed for later.` : ""}</span>
  </Card>;
}
