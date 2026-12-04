import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatStudyDate, getStudyDay } from "@/lib/dates";
import { weeklyPeriod, formatDuration } from "@/features/analytics/analytics-policy";
import { createAnalyticsService } from "@/features/analytics/analytics-service";
import { createWeeklyReviewService } from "@/features/reviews/weekly-review-service";
import { createMissionService, toMissionItem } from "@/features/missions/mission-service";
import { createParkingService, toParkingItem } from "@/features/parking-lot/parking-service";
import { DISTRACTION_TYPES } from "@/features/distractions/distraction-schemas";
import { WeeklyReviewForm } from "./weekly-review-form";
import { ThoughtsToReview } from "./thoughts-to-review";
import { PendingMissionActions } from "@/components/missions/pending-mission-actions";
import { Card } from "@/components/ui/card";

export async function WeeklyReview({ date }: { date?: string | string[] }) {
  const now = new Date(), today = getStudyDay(now).key;
  const current = weeklyPeriod(today);
  let period = current, error = "";
  if (date !== undefined) {
    try { if (typeof date !== "string") throw new RangeError(); const selected = weeklyPeriod(date); if (selected.start > current.start) throw new RangeError(); period = selected; }
    catch { error = "Choose a date in the current week or a previous complete calendar week. Showing this week."; }
  }
  const service = createWeeklyReviewService(prisma, () => now);
  const [review, recent, analytics, missions, thoughts] = await Promise.all([
    service.get(period.start), service.recent(), createAnalyticsService(prisma, () => now).weekly(period.start),
    createMissionService(prisma).listRange(period.start, period.end), createParkingService(prisma).list("UNREVIEWED"),
  ]);
  const stats = analytics.current, pending = missions.filter(mission => mission.status === "PENDING");
  const maxDistraction = Math.max(0, ...stats.distractionTypes.map(item => item.count));
  const common = stats.distractionTypes.filter(item => item.count > 0 && item.count === maxDistraction).map(item => DISTRACTION_TYPES[item.type]).join(" · ") || "None recorded";
  const initial = { weekStartDateKey: period.start, worked: review?.worked ?? "", didNotWork: review?.didNotWork ?? "", biggestObstacle: review?.biggestObstacle ?? "", nextWeekChange: review?.nextWeekChange ?? "" };
  const metrics = [["Recorded focus", formatDuration(stats.focusMilliseconds)], ["Must-Do completed", `${stats.mustDoCompleted}/${stats.mustDoTotal}`], ["Optional completed", `${stats.optionalCompleted}/${stats.optionalTotal}`], ["Net XP", stats.xp], ["Distractions", stats.distractions], ["Most common distraction", common], ["Pending missions", pending.length]];
  return <>
    <div className="mb-7"><p className="mb-3 font-mono text-[10px] tracking-widest text-primary">REFLECT. RESET. CONTINUE.</p><h1 className="text-4xl font-semibold tracking-tight">Weekly Review<span className="text-primary">.</span></h1><p className="mt-3 text-sm leading-6 text-muted">Keep what helped. Make one useful change for next week.</p></div>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-sm font-medium">{formatStudyDate(period.start, { day: "numeric", month: "short", year: "numeric" })} – {formatStudyDate(period.end, { day: "numeric", month: "short", year: "numeric" })}</h2><p className="mt-2 text-[10px] text-muted">Asia/Kolkata · Monday–Sunday · {analytics.inProgress ? "Provisional: this week is still in progress" : "Live persisted historical totals"}</p></div><nav className="flex flex-wrap gap-2" aria-label="Weekly review navigation">{period.previous && <Link className="mission-action" href={`/reviews?view=weekly&date=${period.previous}`}>Previous week</Link>}<Link className="mission-action" href="/reviews?view=weekly">Current week</Link>{period.next && period.next <= current.start && <Link className="mission-action" href={`/reviews?view=weekly&date=${period.next}`}>Next week</Link>}</nav></div>
    <form action="/reviews" className="mb-6 flex flex-wrap items-end gap-2"><input type="hidden" name="view" value="weekly" /><label className="field-label min-w-0">Date in week<input key={period.start} type="date" name="date" required max={today} defaultValue={period.start} /></label><button className="mission-action" type="submit">Open week</button></form>
    {error && <p role="alert" className="mb-5 text-xs leading-6 text-primary">{error}</p>}
    <section aria-label="Recorded weekly statistics" className="mb-6"><dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{metrics.map(([label, value]) => <Card key={label} className="min-w-0 p-4"><dt className="text-[11px] leading-5 text-muted">{label}</dt><dd className="mt-2 font-mono text-lg wrap-anywhere">{value}</dd></Card>)}</dl><p className="mt-4 text-xs leading-6 text-muted">Strong Days {stats.consistency.strong} · Productive Days {stats.consistency.productive} · Saved Days {stats.consistency.saved} · Lost Days {stats.consistency.lost}. Only elapsed days are finalized; today and future days aren’t Lost Days.</p></section>
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_240px]"><WeeklyReviewForm key={period.start} initial={initial} saved={!!review} /><aside className="rounded-xl border border-border bg-surface p-5" aria-label="Weekly review history"><h2 className="text-sm font-medium">Saved weekly reviews</h2><nav className="mt-3 max-h-80 overflow-y-auto" aria-label="Saved weekly reviews">{recent.map(item => <Link key={item.weekStartDateKey} href={`/reviews?view=weekly&date=${item.weekStartDateKey}`} className="mission-action mb-2 w-full" aria-current={item.weekStartDateKey === period.start ? "page" : undefined}>Week of {formatStudyDate(item.weekStartDateKey, { day: "numeric", month: "short", year: "numeric" })}</Link>)}</nav>{!recent.length && <p className="mt-3 text-xs text-muted">No weekly reviews saved yet.</p>}<p className="mt-4 text-[11px] leading-6 text-muted">Recent 30 saved weeks. Use the date field for older reviews.</p></aside></div>
    <Card className="mt-6 p-5 sm:p-6"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-base font-medium">Pending missions in this week</h2><Link href={`/week?date=${period.start}&plan=1`} className="mission-action">Plan Week</Link></div><p className="mt-2 text-xs leading-6 text-muted">Upcoming dates are still planned. Move, drop or replace only by choice; nothing carries automatically.</p><ul className="mt-5 space-y-5">{pending.map(mission => <li key={mission.id} className="border-t border-border pt-4"><h3 className="text-sm leading-6 wrap-anywhere">{mission.title}</h3><p className="mt-1 text-[10px] text-muted">{formatStudyDate(mission.dateKey, { weekday: "short", day: "numeric", month: "short" })} · {mission.dateKey > today ? "Scheduled" : "Pending"}</p><PendingMissionActions mission={toMissionItem(mission)} today={today} /></li>)}</ul>{!pending.length && <p className="mt-4 text-xs text-muted">No pending missions on this week’s active board.</p>}</Card>
    <ThoughtsToReview key={period.start} items={thoughts.map(toParkingItem)} />
  </>;
}
