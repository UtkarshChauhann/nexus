import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function PeriodNavigation({ route, parameter, previous, next, currentLabel, periodLabel }: {
  route: "/heatmap" | "/analytics"; parameter: "end" | "date"; previous: string | null; next: string | null; currentLabel: string; periodLabel: string;
}) {
  return <nav aria-label={`${periodLabel} navigation`} className="flex flex-wrap gap-2">
    {previous && <Link className="mission-action" href={`${route}?${parameter}=${previous}`} aria-label={`Previous ${periodLabel}`}><ChevronLeft size={14} aria-hidden="true" />Previous</Link>}
    <Link className="mission-action" href={route}>{currentLabel}</Link>
    {next && <Link className="mission-action" href={`${route}?${parameter}=${next}`} aria-label={`Next ${periodLabel}`}>Next<ChevronRight size={14} aria-hidden="true" /></Link>}
  </nav>;
}
