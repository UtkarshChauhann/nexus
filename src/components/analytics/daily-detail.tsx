import { Card } from "@/components/ui/card";
import { CATEGORY_LABELS } from "@/features/missions/mission-schemas";
import { formatDuration } from "@/features/analytics/analytics-policy";
import type { AnalyticsDay } from "@/features/analytics/analytics-types";
import { formatStudyDate } from "@/lib/dates";

export function DailyDetail({ day }: { day: AnalyticsDay }) {
  return <Card className="min-w-0 p-5 sm:p-6">
    <section aria-labelledby="daily-detail-title" aria-live="polite" aria-atomic="true">
      <p className="font-mono text-[9px] tracking-widest text-primary">DAY DETAIL</p>
      <h2 id="daily-detail-title" className="mt-3 text-lg font-medium leading-7"><time dateTime={day.dateKey}>{formatStudyDate(day.dateKey, { day: "numeric", month: "long", year: "numeric" })}</time></h2>
      <p className="mt-2 text-xs leading-6 text-muted">{day.classification}</p>
      {day.temporal === "FUTURE" && <p className="mt-3 text-xs leading-6 text-muted">This date hasn’t elapsed. Plans are shown; activity is not counted yet.</p>}
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
        {[["Net XP", day.xp], ["Recorded focus", formatDuration(day.focusMilliseconds)], ["Must-Do", `${day.progress.mustDoCompleted}/${day.progress.mustDoTotal}`], ["Optional", `${day.progress.optionalCompleted}/${day.progress.optionalTotal}`], ["Distractions", day.distractions], ["Must-Do completion", `${day.progress.mustDoPercentage}%`]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[11px] text-muted">{label}</dt><dd className="mt-1 font-mono text-lg wrap-anywhere">{value}</dd></div>)}
      </dl>
      <div className="mt-6 border-t border-border pt-5">
        <h3 className="text-xs font-medium">Completed missions</h3>
        {day.completedMissions.length ? <ul className="mt-4 space-y-4">{day.completedMissions.map(mission => <li key={mission.id}><p className="text-sm leading-6 wrap-anywhere">{mission.title}</p><p className="mt-1 text-[10px] text-muted">{CATEGORY_LABELS[mission.category]}</p></li>)}</ul> : <p className="mt-3 text-xs leading-6 text-muted">No completed missions recorded for this date.</p>}
      </div>
      <p className="mt-5 text-[11px] leading-5 text-muted">No Must-Do missions means 0% completion. Focus uses saved work only; breaks and pauses are excluded.</p>
    </section>
  </Card>;
}
