"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Card } from "@/components/ui/card";
import { DailyDetail } from "./daily-detail";
import { HEATMAP_LEVEL_CLASSES } from "@/features/analytics/analytics-policy";
import type { AnalyticsDay } from "@/features/analytics/analytics-types";
import { formatStudyDate } from "@/lib/dates";

export function ContributionGrid({ days, today }: { days: AnalyticsDay[]; today: string }) {
  const initial = days.findIndex(day => day.dateKey === today);
  const [selected, setSelected] = useState(initial >= 0 ? initial : days.length - 1);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, []);
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -(index % 7), End: 6 - index % 7 };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(days.length - 1, index + step));
    setSelected(next); buttons.current[next]?.focus();
  }
  return <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
    <Card className="min-w-0 p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-medium">Your consistency, one day at a time</h2><span className="font-mono text-[11px] text-muted">13 WEEKS · MON–SUN</span></div>
      <p id="heatmap-help" className="mb-5 text-xs leading-6 text-muted">Choose a day to see its records. Arrow keys select a day or week; Enter or Space also selects. Scroll the grid on narrow screens.</p>
      <div ref={scroller} role="group" aria-label="Study activity by date" aria-describedby="heatmap-help" className="max-w-full overflow-x-auto pb-3">
        <div className="flex w-max gap-0">
          <div aria-hidden="true" className="sticky left-0 z-10 w-9 shrink-0 bg-surface pt-6">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(label => <div key={label} className="flex h-11 items-center font-mono text-[11px] text-muted">{label}</div>)}</div>
          {Array.from({ length: 13 }, (_, week) => {
            const dates = days.slice(week * 7, week * 7 + 7);
            const labelDay = dates.find(day => day.dateKey.endsWith("-01")) ?? (week === 0 ? dates[0] : null);
            return <div key={dates[0].dateKey} className="w-11 shrink-0">
              <p aria-hidden="true" className="h-6 text-center font-mono text-[11px] text-muted">{labelDay ? formatStudyDate(labelDay.dateKey, { month: "short" }) : ""}</p>
              {dates.map((day, offset) => {
                const index = week * 7 + offset;
                return <button key={day.dateKey} ref={element => { buttons.current[index] = element; }} type="button"
                  aria-label={`${formatStudyDate(day.dateKey, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${day.xp} net XP, ${day.classification}`}
                  aria-pressed={selected === index} aria-current={day.dateKey === today ? "date" : undefined}
                  tabIndex={selected === index ? 0 : -1} onClick={() => setSelected(index)} onKeyDown={event => move(event, index)}
                  className="flex size-11 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-elevated focus-visible:relative focus-visible:z-20 focus-visible:bg-elevated">
                  <span aria-hidden="true" className={`size-6 rounded-[5px] border ${HEATMAP_LEVEL_CLASSES[day.intensity]} ${selected === index ? "border-foreground ring-2 ring-primary/60 ring-offset-2 ring-offset-surface" : day.temporal === "FUTURE" ? "border-dashed border-muted/50 opacity-40" : "border-foreground/5"}`} />
                </button>;
              })}
            </div>;
          })}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-x-4 gap-y-3 border-t border-border pt-5" aria-label="Heatmap XP intensity legend">{["Below 100", "100–149", "150–199", "200–299", "300+"].map((label, index) => <span key={label} className="flex items-center gap-2 font-mono text-[11px] text-muted"><span aria-hidden="true" className={`size-3 rounded-[3px] ${HEATMAP_LEVEL_CLASSES[index]}`} />{label} XP</span>)}</div>
      <p className="mt-4 text-[11px] leading-6 text-muted">Dark cells aren’t completed days. XP intensity and daily classification have different thresholds. Dashed cells are future dates.</p>
    </Card>
    <DailyDetail day={days[selected]} />
  </div>;
}
