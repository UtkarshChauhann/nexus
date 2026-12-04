import { Card } from "@/components/ui/card";
import { DISTRACTION_TYPES } from "@/features/distractions/distraction-schemas";
import type { WeekSummary } from "@/features/analytics/analytics-types";

export function DistractionBreakdown({ summary }: { summary: WeekSummary }) {
  const most = Math.max(0, ...summary.distractionTypes.map(item => item.count));
  const top = summary.distractionTypes.filter(item => most > 0 && item.count === most);
  return <Card className="min-w-0 p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-medium">What pulled your attention</h2><span className="font-mono text-[10px] text-muted">{summary.distractions} RECORDED</span></div>
    <p className="mt-3 text-[11px] leading-6 text-muted">{top.length ? `Most common${top.length > 1 ? " (tie)" : ""}: ${top.map(item => DISTRACTION_TYPES[item.type]).join(" · ")}` : "No distractions were logged for this week."}</p>
    {summary.distractions > 0 && <ul className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2" aria-label="Distractions by type">{summary.distractionTypes.map(item => <li key={item.type}><div className="flex items-center justify-between gap-3 text-[11px]"><span className="text-muted">{DISTRACTION_TYPES[item.type]}</span><span className="font-mono">{item.count}</span></div><div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded bg-elevated"><div className="h-full bg-primary/50" style={{ width: `${item.count / summary.distractions * 100}%` }} /></div></li>)}</ul>}
    <p className="mt-5 text-[11px] leading-6 text-muted">Only explicit self-reports are counted. No browsing activity or blocked-site attempts are inferred. A day-by-day count appears alongside focus time.</p>
  </Card>;
}
