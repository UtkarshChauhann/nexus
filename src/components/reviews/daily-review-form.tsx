"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { saveReviewAction } from "@/features/reviews/review-actions";
import type { ReviewFields } from "@/features/reviews/review-schemas";

export function DailyReviewForm({ initial, saved, suggestion }: { initial: ReviewFields; saved: boolean; suggestion: string }) {
  const [pending, transition] = useTransition();
  const guard = useRef(false);
  const distractionHint = useId();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guard.current) return;
    const fields = new FormData(event.currentTarget);
    const payload = { dateKey: initial.dateKey, wentWell: fields.get("wentWell"), biggestDistraction: fields.get("biggestDistraction"), improvementTomorrow: fields.get("improvementTomorrow"), notes: fields.get("notes") };
    guard.current = true; setError(""); setNotice("");
    transition(async () => {
      try {
        const result = await saveReviewAction(payload);
        if (!result.ok) setError(result.message); else setNotice(result.message);
      } catch { setError("The save was not confirmed. Your responses are kept; please retry."); }
      finally { guard.current = false; }
    });
  }
  return <Card className="p-5 sm:p-6">
    <h2 className="text-lg font-medium">{saved ? "Edit daily review" : "A short reflection"}</h2>
    <p className="mt-2 text-xs leading-6 text-muted">Two or three minutes. A few words are enough; every response can be left empty.</p>
    <form onSubmit={submit} className="mt-5 space-y-5">
      <fieldset disabled={pending} className="space-y-5">
        <label className="field-label">What went well?<textarea name="wentWell" rows={2} maxLength={1000} defaultValue={initial.wentWell} placeholder="One small win counts." /></label>
        <div><label className="field-label">Biggest distraction<input name="biggestDistraction" maxLength={200} defaultValue={initial.biggestDistraction} aria-describedby={suggestion ? distractionHint : undefined} placeholder="What pulled your attention away?" /></label>{suggestion && <p id={distractionHint} className="mt-2 text-[11px] leading-6 text-muted">Most recorded this day: {suggestion}. You can correct or clear this.</p>}</div>
        <label className="field-label">What should change tomorrow?<textarea name="improvementTomorrow" rows={2} maxLength={1000} defaultValue={initial.improvementTomorrow} placeholder="One practical adjustment." /></label>
        <details><summary className="min-h-11 cursor-pointer py-3 text-xs text-muted">Optional note</summary><label className="field-label mt-2">A short note about the day<textarea name="notes" rows={2} maxLength={1000} defaultValue={initial.notes} /></label></details>
      </fieldset>
      {error && <p role="alert" className="text-xs leading-6 text-primary">{error}</p>}
      <p role="status" className={notice ? "text-xs leading-6 text-success" : "sr-only"}>{notice}</p>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={pending}>{pending ? "Saving…" : saved || notice ? "Save review changes" : "Save daily review"}</Button><Link href="/today" className="mission-action">Return to Today</Link></div>
      <p className="text-[11px] leading-5 text-muted">Reviews award no XP and create no missions. Tomorrow’s plan stays yours.</p>
    </form>
  </Card>;
}
