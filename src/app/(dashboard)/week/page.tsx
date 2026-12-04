import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { MissionBoard } from "@/components/missions/mission-section";
import { getMissionProgress, studyDateSchema } from "@/features/missions/mission-schemas";
import { createMissionService, toMissionItem } from "@/features/missions/mission-service";
import { formatStudyDate, getStudyDay, getStudyWeek, shiftStudyDate, STUDY_TIMEZONE } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { createProgressionService } from "@/features/progression/xp-service";
import { getDailyPerformance } from "@/features/progression/xp-policy";
import { WeekPlanner } from "@/components/missions/week-planner";

export const metadata: Metadata = { title: "Week" };

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ date?: string | string[]; plan?: string | string[] }> }) {
  await connection();
  const today = getStudyDay().key;
  const query = await searchParams;
  const planning = query.plan === "1";
  const planQuery = planning ? "&plan=1" : "";
  let selectedDate = today;
  let dates = getStudyWeek(today);
  let error = "";
  if (query.date !== undefined) {
    const parsed = studyDateSchema.safeParse(query.date);
    if (parsed.success) {
      try { dates = getStudyWeek(parsed.data); selectedDate = parsed.data; }
      catch { error = "Choose a date whose full week fits within years 0001–9999. Showing the current week."; }
    } else error = "Choose a valid calendar date in YYYY-MM-DD format. Showing the current week.";
  }
  const [missions, progression] = await Promise.all([
    createMissionService(prisma).listRange(dates[0], dates[6]),
    createProgressionService(prisma).summary(today),
  ]);
  const selectedMissions = missions.filter(mission => mission.dateKey === selectedDate);
  let previous: string | null = null;
  let next: string | null = null;
  try { const date = shiftStudyDate(dates[0], -7); getStudyWeek(date); previous = date; } catch { /* Calendar boundary. */ }
  try { const date = shiftStudyDate(dates[0], 7); getStudyWeek(date); next = date; } catch { /* Calendar boundary. */ }

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 flex items-center gap-2 font-mono text-[10px] tracking-[0.17em] text-primary"><span className="h-px w-5 bg-primary/60" aria-hidden="true" /> ONE WEEK, ONE DAY AT A TIME</p>
          <h1 className="text-4xl font-semibold tracking-[-0.045em] sm:text-[42px]">Week<span className="text-primary">.</span></h1>
          <p className="mt-3 text-sm leading-6 text-muted">A clear view of what’s scheduled. Make room for the next step.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3"><p className="font-mono text-[10px] text-muted">{STUDY_TIMEZONE} · MONDAY–SUNDAY</p><Link href={`/week?date=${selectedDate}${planning ? "" : "&plan=1"}`} className="mission-action !text-primary">{planning ? "Day view" : "Plan Week"}</Link></div>
      </div>
      <section aria-label="Weekly calendar" className="mb-9">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-sm font-medium"><CalendarDays size={16} className="text-primary" aria-hidden="true" /> {formatStudyDate(dates[0], { day: "numeric", month: "short" })} – {formatStudyDate(dates[6], { day: "numeric", month: "short", year: "numeric" })}</h2>
          <nav aria-label="Week navigation" className="flex flex-wrap gap-2">
            {previous && <Link href={`/week?date=${previous}${planQuery}`} className="mission-action" aria-label="Previous week"><ChevronLeft size={14} aria-hidden="true" /> Previous</Link>}
            <Link href={`/week?date=${today}${planQuery}`} className="mission-action">Current week</Link>
            {next && <Link href={`/week?date=${next}${planQuery}`} className="mission-action" aria-label="Next week">Next <ChevronRight size={14} aria-hidden="true" /></Link>}
          </nav>
        </div>
        <form action="/week" className="mb-5 flex flex-wrap items-end gap-2">
          {planning && <input type="hidden" name="plan" value="1" />}
          <label className="field-label min-w-0">Select a date<input key={selectedDate} type="date" name="date" defaultValue={selectedDate} required /></label>
          <button type="submit" className="mission-action">Go to date</button>
        </form>
        {error && <p role="alert" className="mb-4 rounded-lg border border-primary/30 p-3 text-sm leading-6 text-primary">{error}</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {dates.map(date => {
            const progress = getMissionProgress(missions.filter(mission => mission.dateKey === date));
            const xp = progression.days.find(day => day.dateKey === date)?.xp ?? 0;
            return <Link key={date} href={`/week?date=${date}${planQuery}`} aria-current={date === selectedDate ? "date" : undefined} aria-label={`${formatStudyDate(date)}, ${progress.mustDoCompleted} of ${progress.mustDoTotal} Must-Do completed, ${progress.optionalCompleted} of ${progress.optionalTotal} Optional completed, ${progress.overallTotal} missions`} className={`min-w-0 rounded-lg border p-3 transition-colors hover:bg-elevated ${date === selectedDate ? "border-primary/50 bg-primary/10" : "border-border bg-surface"}`}>
              <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-mono text-[10px] text-muted">{formatStudyDate(date, { weekday: "short" })}</span>{date === today && <span className="text-[9px] text-primary">Today</span>}</div>
              <p className="mt-2 text-lg font-medium">{formatStudyDate(date, { day: "numeric", month: "short" })}</p>
              <p className="mt-3 text-[10px] text-muted">Must-Do <span className="font-mono text-foreground">{progress.mustDoCompleted}/{progress.mustDoTotal}</span></p>
              <p className="mt-1.5 text-[10px] text-muted">Optional <span className="font-mono text-foreground">{progress.optionalCompleted}/{progress.optionalTotal}</span></p>
              <progress className="mission-progress mt-3 h-1 w-full" value={progress.mustDoPercentage} max={100} aria-label={`${date} Must-Do completion`} />
              <p className="mt-2 font-mono text-[9px] text-muted">{progress.overallTotal} {progress.overallTotal === 1 ? "mission" : "missions"} · {progress.mustDoPercentage}%</p>
              <p className="mt-2 font-mono text-[9px] text-primary">{xp} XP</p>
              <p className="mt-1 text-[8px] text-muted">{date > today ? "Scheduled" : getDailyPerformance(xp, date === today).label}</p>
            </Link>;
          })}
        </div>
      </section>
      {planning ? <WeekPlanner dates={dates} missions={missions.map(toMissionItem)} today={today} /> : <MissionBoard missions={selectedMissions.map(toMissionItem)} dateKey={selectedDate} heading={formatStudyDate(selectedDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />}
    </>
  );
}

