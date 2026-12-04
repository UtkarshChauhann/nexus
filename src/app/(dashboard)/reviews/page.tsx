import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DailyReviewForm } from "@/components/reviews/daily-review-form";
import { DailyReviewSummary } from "@/components/reviews/daily-review-summary";
import { createReviewService } from "@/features/reviews/review-service";
import { studyDateSchema } from "@/features/missions/mission-schemas";
import { formatStudyDate, getStudyDay } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { WeeklyReview } from "@/components/reviews/weekly-review";

export const metadata: Metadata = { title: "Reviews" };
export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ date?: string | string[]; view?: string | string[] }> }) {
  await connection();
  const today = getStudyDay().key;
  const query = await searchParams;
  const weekly = query.view === "weekly";
  const tabs = <nav aria-label="Review type" className="mb-7 flex flex-wrap gap-2"><Link href="/reviews" className={`mission-action ${!weekly ? "!text-primary border-primary/40" : ""}`} aria-current={!weekly ? "page" : undefined}>Daily Review</Link><Link href="/reviews?view=weekly" className={`mission-action ${weekly ? "!text-primary border-primary/40" : ""}`} aria-current={weekly ? "page" : undefined}>Weekly Review</Link></nav>;
  if (weekly) return <>{tabs}<WeeklyReview date={query.date} /></>;
  const parsed = studyDateSchema.safeParse(query.date ?? today);
  const valid = parsed.success && parsed.data <= today;
  const dateKey = valid ? parsed.data : today;
  const service = createReviewService(prisma);
  const [day, recent] = await Promise.all([service.day(dateKey), service.recent()]);
  const initial = { dateKey, wentWell: day.review?.wentWell ?? "", biggestDistraction: day.review?.biggestDistraction ?? day.suggestedDistraction, improvementTomorrow: day.review?.improvementTomorrow ?? "", notes: day.review?.notes ?? "" };
  return <>
    {tabs}
    <div className="mb-8"><p className="mb-3 font-mono text-[10px] tracking-[0.17em] text-primary">REFLECT. RESET. CONTINUE.</p><h1 className="text-4xl font-semibold tracking-[-0.045em]">Daily Review<span className="text-primary">.</span></h1><p className="mt-3 text-sm leading-6 text-muted">A small reflection. One useful change for tomorrow.</p></div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-sm font-medium">{dateKey === today ? "Today" : "Previous day"} · {formatStudyDate(dateKey, { day: "numeric", month: "long", year: "numeric" })}</h2><p className="mt-2 font-mono text-[10px] text-muted">Asia/Kolkata</p></div><form action="/reviews" className="flex min-w-0 flex-wrap items-end gap-2"><label className="field-label min-w-0">Study date<input key={dateKey} name="date" type="date" defaultValue={dateKey} max={today} required /></label><button type="submit" className="mission-action">Open date</button><Link href="/reviews" className="mission-action">Today’s review</Link></form></div>
    {!valid && <p role="alert" className="mb-5 text-xs leading-6 text-primary">Choose today or a valid previous study date. Showing today’s review.</p>}
    <DailyReviewSummary day={day} />
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_240px]">
      <DailyReviewForm key={dateKey} initial={initial} saved={!!day.review} suggestion={day.suggestedDistraction} />
      <aside className="min-w-0 rounded-xl border border-border bg-surface p-5" aria-label="Review history"><h2 className="text-sm font-medium">Previous daily reviews</h2><p className="mt-2 text-xs leading-6 text-muted">Recent 60 saved dates. Use the date field to open any older day.</p><nav className="mt-3 max-h-80 overflow-y-auto" aria-label="Saved daily reviews">{recent.map(review => <Link key={review.dateKey} href={`/reviews?date=${review.dateKey}`} aria-current={review.dateKey === dateKey ? "page" : undefined} className={`mission-action mb-2 w-full ${review.dateKey === dateKey ? "!text-primary" : ""}`}>{formatStudyDate(review.dateKey, { day: "numeric", month: "short", year: "numeric" })}</Link>)}</nav>{!recent.length && <p className="mt-2 text-xs text-muted">No reviews saved yet.</p>}<p className="mt-5 border-t border-border pt-4 text-[11px] leading-6 text-muted">Weekly Review is available in the tab above.</p></aside>
    </div>
  </>;
}

