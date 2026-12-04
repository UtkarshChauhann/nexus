import type { Metadata } from "next";
import { connection } from "next/server";
import { ContributionGrid } from "@/components/analytics/contribution-grid";
import { PeriodNavigation } from "@/components/analytics/period-navigation";
import { createAnalyticsService } from "@/features/analytics/analytics-service";
import { formatDuration, heatmapPeriod } from "@/features/analytics/analytics-policy";
import { formatStudyDate, getStudyDay, STUDY_TIMEZONE } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Heatmap" };
export default async function HeatmapPage({ searchParams }: { searchParams: Promise<{ end?: string | string[] }> }) {
  await connection();
  const now = new Date(), today = getStudyDay(now).key, query = await searchParams;
  let anchor = today, error = "";
  if (query.end !== undefined) {
    try {
      if (typeof query.end !== "string") throw new RangeError();
      heatmapPeriod(query.end, today); anchor = query.end;
    } catch { error = "Choose a valid date with thirteen complete weeks, no later than the current period. Showing the current period."; }
  }
  const { days, period } = await createAnalyticsService(prisma, () => now).heatmap(anchor);
  return <>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 font-mono text-[10px] tracking-[0.17em] text-primary">A RECORD OF SHOWING UP</p><h1 className="text-4xl font-semibold tracking-tight sm:text-[42px]">Heatmap<span className="text-primary">.</span></h1><p className="mt-3 max-w-lg text-sm leading-6 text-muted">Small steps leave a trace. Explore the work you’ve actually recorded.</p></div><p className="font-mono text-[10px] text-muted">{STUDY_TIMEZONE}</p></div>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><h2 className="text-sm">{formatStudyDate(period.start, { day: "numeric", month: "short", year: "numeric" })} – {formatStudyDate(period.end, { day: "numeric", month: "short", year: "numeric" })}</h2><PeriodNavigation route="/heatmap" parameter="end" previous={period.previous} next={period.next} currentLabel="Current period" periodLabel="13-week period" /></div>
    {error && <p role="alert" className="mb-5 rounded-lg border border-primary/30 p-4 text-xs leading-6 text-primary">{error}</p>}
    <dl className="mb-7 flex flex-wrap gap-x-9 gap-y-4">{[["Net XP in period", days.reduce((sum, day) => sum + day.xp, 0)], ["Recorded focus", formatDuration(days.reduce((sum, day) => sum + day.focusMilliseconds, 0))], ["Days at 100+ XP", days.filter(day => day.xp >= 100).length]].map(([label, value]) => <div key={label}><dt className="text-[10px] text-muted">{label}</dt><dd className="mt-2 font-mono text-xl">{value}</dd></div>)}</dl>
    <ContributionGrid key={period.start} days={days} today={today} />
  </>;
}
