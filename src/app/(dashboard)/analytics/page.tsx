import type { Metadata } from "next";
import { connection } from "next/server";
import { WeeklyOverview } from "@/components/analytics/weekly-overview";
import { FocusByDay, FocusDistribution } from "@/components/analytics/focus-distribution";
import { DistractionBreakdown } from "@/components/analytics/distraction-breakdown";
import { PeriodNavigation } from "@/components/analytics/period-navigation";
import { createAnalyticsService } from "@/features/analytics/analytics-service";
import { weeklyPeriod } from "@/features/analytics/analytics-policy";
import { formatStudyDate, getStudyDay, STUDY_TIMEZONE } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Analytics" };
export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  await connection();
  const now = new Date(), today = getStudyDay(now).key, query = await searchParams;
  let anchor = today, error = "";
  if (query.date !== undefined) {
    try {
      if (typeof query.date !== "string") throw new RangeError();
      weeklyPeriod(query.date); anchor = query.date;
    } catch { error = "Choose a valid calendar date whose complete week fits within years 0001–9999. Showing the current week."; }
  }
  const data = await createAnalyticsService(prisma, () => now).weekly(anchor);
  return <>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 font-mono text-[10px] tracking-[0.17em] text-primary">LOOK BACK. MOVE FORWARD.</p><h1 className="text-4xl font-semibold tracking-tight sm:text-[42px]">Analytics<span className="text-primary">.</span></h1><p className="mt-3 max-w-lg text-sm leading-6 text-muted">See where your time went, and how this week compares.</p></div><p className="font-mono text-[10px] text-muted">{STUDY_TIMEZONE} · MON–SUN</p></div>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-sm">{formatStudyDate(data.period.start, { day: "numeric", month: "short", year: "numeric" })} – {formatStudyDate(data.period.end, { day: "numeric", month: "short", year: "numeric" })}</h2><p className="mt-2 text-[10px] text-muted">{data.previousPeriod ? `Previous week: ${formatStudyDate(data.previousPeriod.start, { day: "numeric", month: "short", year: "numeric" })} – ${formatStudyDate(data.previousPeriod.end, { day: "numeric", month: "short", year: "numeric" })}` : "No earlier complete week in the supported calendar."}</p></div><PeriodNavigation route="/analytics" parameter="date" previous={data.period.previous} next={data.period.next} currentLabel="Current week" periodLabel="week" /></div>
    {error && <p role="alert" className="mb-5 rounded-lg border border-primary/30 p-4 text-xs leading-6 text-primary">{error}</p>}
    {!data.current.hasActivity && <p className="mb-6 rounded-xl border border-dashed border-border bg-surface px-5 py-4 text-sm leading-6 text-muted">{data.future ? "This week is ahead of you. Scheduled missions will appear here; recorded activity starts when the dates arrive." : "No activity recorded for this week. Complete a mission or save some Focus work to build your record."}</p>}
    <WeeklyOverview data={data} />
    <div className="mt-6 grid items-start gap-6 xl:grid-cols-2"><FocusByDay days={data.days} summary={data.current} /><FocusDistribution summary={data.current} /></div>
    <div className="mt-6"><DistractionBreakdown summary={data.current} /></div>
    <p className="mt-6 text-[11px] leading-6 text-muted">Mission totals follow the current board: deleted and recovery-replaced missions are excluded, and rescheduled completions move with their study date. Saved focus history stays on the date it was recorded, including work on deleted or replaced missions. Category edits reattribute that linked mission’s historical focus time.</p>
  </>;
}
