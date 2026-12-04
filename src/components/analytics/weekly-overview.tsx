import { Card } from "@/components/ui/card";
import { compareMetric, formatDuration } from "@/features/analytics/analytics-policy";
import type { WeeklyAnalytics } from "@/features/analytics/analytics-service";
import { formatStudyDate } from "@/lib/dates";

export function WeeklyOverview({ data }: { data: WeeklyAnalytics }) {
  const { current, previous, future } = data;
  const baseline = !!previous?.hasActivity && !future;
  const number = (value: number) => String(value);
  const cards = [
    { label: "Recorded focus", value: current.focusMilliseconds, before: previous?.focusMilliseconds ?? null, format: formatDuration, baseline },
    { label: "Planned missions", value: current.plannedMissions, before: previous?.plannedMissions ?? null, format: number, baseline },
    { label: "Completed missions", value: current.completedMissions, before: previous?.completedMissions ?? null, format: number, baseline: baseline && !!previous?.plannedMissions },
    { label: "Must-Do completion", value: current.mustDoPercentage, before: previous?.mustDoPercentage ?? null, format: (value: number) => `${value}%`, deltaFormat: (value: number) => `${value} pp`, baseline: baseline && !!previous?.mustDoTotal, detail: `${current.mustDoCompleted}/${current.mustDoTotal} completed` },
    { label: "Optional completion", value: current.optionalPercentage, before: previous?.optionalPercentage ?? null, format: (value: number) => `${value}%`, deltaFormat: (value: number) => `${value} pp`, baseline: baseline && !!previous?.optionalTotal, detail: `${current.optionalCompleted}/${current.optionalTotal} completed` },
    { label: "Net XP", value: current.xp, before: previous?.xp ?? null, format: number, baseline },
    { label: "Distractions recorded", value: current.distractions, before: previous?.distractions ?? null, format: number, baseline },
    { label: "Average work / session", value: current.averageSessionMilliseconds, before: previous?.averageSessionMilliseconds ?? null, format: formatDuration, baseline: baseline && !!previous?.workSessionCount && current.averageSessionMilliseconds !== null, detail: `${current.workSessionCount} ${current.workSessionCount === 1 ? "session" : "sessions"} with recorded work` },
  ];
  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{cards.map(card => {
      const comparison = compareMetric(card.value ?? 0, card.before, card.baseline);
      const difference = comparison.difference;
      return <Card key={card.label} className="min-w-0 p-4 sm:p-5"><h2 className="text-[11px] leading-5 text-muted">{card.label}</h2>
        <p className="mt-3 font-mono text-xl leading-8 tracking-tight wrap-anywhere sm:text-2xl">{card.value === null ? "—" : card.format(card.value)}</p>
        {card.detail && <p className="mt-1 text-[10px] leading-5 text-muted">{card.detail}</p>}
        <p className="mt-3 border-t border-border pt-3 text-[10px] leading-5 text-muted">{future ? "Future week · not elapsed" : card.before === null ? "No previous session data to compare" : `Previous: ${card.format(card.before)}`}</p>
        {!future && <p className="mt-1 font-mono text-[10px] leading-5 text-muted">{difference === null ? "No comparable prior data" : `${difference > 0 ? "+" : difference < 0 ? "−" : ""}${(card.deltaFormat ?? card.format)(Math.abs(difference))} vs previous week`}</p>}
      </Card>;
    })}</div>
    <p className="mt-4 text-[11px] leading-6 text-muted">{data.inProgress ? "This week is in progress; comparison uses the full previous week." : future ? "Only scheduled plans are shown for this future week. Activity is excluded." : "Comparison uses the full previous Monday–Sunday week."} No percentage increases from zero. Completion changes use percentage points (pp).</p>
    <Card className="mt-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-sm font-medium">Weekly consistency</h2><p className="mt-2 text-[11px] leading-6 text-muted">{current.consistency.finalized} elapsed days finalized. Today stays in progress; future days aren’t Lost Days.</p></div><p className="text-[11px] leading-6 text-muted">Current streak <span className="ml-2 font-mono text-base text-success">{data.streak.current} days</span><span className="block text-[10px]">As of {formatStudyDate(data.today, { day: "numeric", month: "short", year: "numeric" })}</span></p></div>
      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">{[["Strong Days", current.consistency.strong], ["Productive Days", current.consistency.productive], ["Saved Days", current.consistency.saved], ["Lost Days", current.consistency.lost]].map(([label, value]) => <div key={label}><dt className="text-[11px] text-muted">{label}</dt><dd className="mt-2 font-mono text-2xl">{value}</dd></div>)}</dl>
    </Card>
  </>;
}
