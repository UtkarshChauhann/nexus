import { Card } from "@/components/ui/card";
import type { createReviewService } from "@/features/reviews/review-service";

type Summary = Awaited<ReturnType<ReturnType<typeof createReviewService>["day"]>>;
export function DailyReviewSummary({ day }: { day: Summary }) {
  const metrics = [
    ["Must-Do completed", `${day.progress.mustDoCompleted} / ${day.progress.mustDoTotal}`],
    ["Optional completed", `${day.progress.optionalCompleted} / ${day.progress.optionalTotal}`],
    ["Focus recorded", `${Math.floor(day.focusSeconds / 60)}m ${day.focusSeconds % 60}s`],
    ["XP earned (net)", String(day.xp)], ["Distractions recorded", String(day.distractionCount)],
  ];
  return <section aria-label="Persisted daily summary" className="mb-7"><h2 className="mb-3 text-sm font-medium">The day, as recorded</h2><dl className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-3 xl:grid-cols-5">{metrics.map(([label, value]) => <Card key={label} className="min-w-0 p-3 sm:p-4"><dt className="text-[11px] leading-5 text-muted">{label}</dt><dd className="mt-1 font-mono text-base sm:mt-2 sm:text-lg text-foreground">{value}</dd></Card>)}</dl><p className="mt-3 text-[11px] leading-6 text-muted">Live persisted totals for this study date. Work slices only; breaks and estimates are excluded. Replaced missions are excluded from completion counts.</p></section>;
}
