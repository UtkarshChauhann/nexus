"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { saveWeeklyReviewAction } from "@/features/reviews/review-actions";
import type { WeeklyReviewFields } from "@/features/reviews/weekly-review-service";

export function WeeklyReviewForm({ initial, saved }: { initial: WeeklyReviewFields; saved: boolean }) {
  const guard = useRef(false), [pending, transition] = useTransition();
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (guard.current) return;
    const fields = new FormData(event.currentTarget);
    const data = { weekStartDateKey: initial.weekStartDateKey, worked: fields.get("worked"), didNotWork: fields.get("didNotWork"), biggestObstacle: fields.get("biggestObstacle"), nextWeekChange: fields.get("nextWeekChange") };
    guard.current = true; setError(""); setNotice("");
    transition(async () => {
      try { const result = await saveWeeklyReviewAction(data); if (!result.ok) setError(result.message); else setNotice(result.message); }
      catch { setError("The save was not confirmed. Your responses are kept; retry to save this week."); }
      finally { guard.current = false; }
    });
  }
  return <Card className="p-5 sm:p-6"><h2 className="text-lg font-medium">{saved ? "Edit weekly reflection" : "A short weekly reflection"}</h2><p className="mt-2 text-xs leading-6 text-muted">Three to five minutes. Every field is optional. You can save before Sunday and edit later.</p>
    <form onSubmit={submit} className="mt-5 space-y-5"><fieldset disabled={pending} className="space-y-5">
      <label className="field-label">What worked this week?<textarea name="worked" rows={2} maxLength={1000} defaultValue={initial.worked} /></label>
      <label className="field-label">What didn’t work?<textarea name="didNotWork" rows={2} maxLength={1000} defaultValue={initial.didNotWork} /></label>
      <label className="field-label">What was the biggest obstacle?<textarea name="biggestObstacle" rows={2} maxLength={1000} defaultValue={initial.biggestObstacle} /></label>
      <label className="field-label">What should change next week?<textarea name="nextWeekChange" rows={2} maxLength={1000} defaultValue={initial.nextWeekChange} /></label>
    </fieldset>{error && <p role="alert" className="text-xs leading-6 text-primary">{error}</p>}<p role="status" className={notice ? "text-xs text-success" : "sr-only"}>{notice}</p><Button type="submit" disabled={pending}>{pending ? "Saving…" : saved || notice ? "Save review changes" : "Save weekly review"}</Button><p className="text-[11px] leading-6 text-muted">Reviews award no XP. No missions are generated; statistics remain live read-only totals.</p></form>
  </Card>;
}
