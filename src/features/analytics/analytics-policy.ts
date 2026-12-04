import { CATEGORY_LABELS, getMissionProgress, studyDateSchema } from "@/features/missions/mission-schemas";
import { DISTRACTION_TYPES } from "@/features/distractions/distraction-schemas";
import { getDailyPerformance } from "@/features/progression/xp-policy";
import { getStudyWeek, shiftStudyDate } from "@/lib/dates";
import type { ActivityRecords, AnalyticsDay, CategoryKey, WeekSummary } from "./analytics-types";

export const HEATMAP_THRESHOLDS = [100, 150, 200, 300] as const;
export const HEATMAP_LEVEL_CLASSES = ["bg-[#292a37]", "bg-[#294437]", "bg-[#3c6a51]", "bg-[#76a98a]", "bg-[#9b8cde]"] as const;
export function heatmapIntensity(xp: number) { return HEATMAP_THRESHOLDS.filter(threshold => xp >= threshold).length; }
export const ANALYTICS_CATEGORY_LABELS = { ...CATEGORY_LABELS, COLLEGE: "College / Semester", UNASSIGNED: "Unassigned" };

function weekNeighbor(start: string, amount: number) {
  try { return getStudyWeek(shiftStudyDate(start, amount))[0]; } catch { return null; }
}
export function weeklyPeriod(anchor: string) {
  const dates = getStudyWeek(studyDateSchema.parse(anchor));
  return { start: dates[0], end: dates[6], dates, previous: weekNeighbor(dates[0], -7), next: weekNeighbor(dates[0], 7) };
}
/** Thirteen complete Monday–Sunday columns, including the current week by default. */
export function heatmapPeriod(anchor: string, today: string) {
  const currentEnd = getStudyWeek(studyDateSchema.parse(today))[6];
  const end = getStudyWeek(studyDateSchema.parse(anchor))[6];
  if (end > currentEnd) throw new RangeError("Choose the current heatmap period or an earlier period.");
  const start = shiftStudyDate(end, -90);
  const dates = Array.from({ length: 91 }, (_, index) => shiftStudyDate(start, index));
  let previous: string | null = null;
  let next: string | null = null;
  try { const candidate = shiftStudyDate(end, -91); shiftStudyDate(candidate, -90); previous = candidate; } catch { /* Calendar boundary. */ }
  if (end < currentEnd) {
    try { next = [shiftStudyDate(end, 91), currentEnd].sort()[0]; } catch { next = currentEnd; }
  }
  return { start, end, dates, previous, next };
}
export function dailyClassification(date: string, today: string, xp: number) {
  if (date > today) return { temporal: "FUTURE" as const, classification: "Scheduled", finalTier: null };
  const performance = getDailyPerformance(xp, date === today);
  if (date === today) return { temporal: "TODAY" as const, classification: performance.tier === "LOST DAY" ? "In progress" : `In progress · ${performance.tier.toLowerCase()} so far`, finalTier: null };
  return { temporal: "PAST" as const, classification: performance.label, finalTier: performance.tier };
}
export function buildAnalyticsDays(dates: string[], records: ActivityRecords, today: string): AnalyticsDay[] {
  const missions = new Map<string, ActivityRecords["missions"]>();
  for (const mission of records.missions) {
    if (mission.deletedAt || mission.droppedAt) continue;
    const day = missions.get(mission.dateKey) ?? []; day.push(mission); missions.set(mission.dateKey, day);
  }
  const xp = new Map(records.xp.map(day => [day.dateKey, day]));
  const work = new Map<string, number>();
  for (const slice of records.work) work.set(slice.dateKey, (work.get(slice.dateKey) ?? 0) + slice.milliseconds);
  const distractions = new Map<string, number>();
  for (const event of records.distractions) distractions.set(event.dateKey, (distractions.get(event.dateKey) ?? 0) + event.count);
  return dates.map(dateKey => {
    const future = dateKey > today;
    const planned = missions.get(dateKey) ?? [];
    const netXP = future ? 0 : xp.get(dateKey)?.xp ?? 0;
    return { dateKey, ...dailyClassification(dateKey, today, netXP), xp: netXP,
      xpEntries: future ? 0 : xp.get(dateKey)?.entries ?? 0,
      intensity: future ? 0 : heatmapIntensity(netXP),
      focusMilliseconds: future ? 0 : work.get(dateKey) ?? 0,
      distractions: future ? 0 : distractions.get(dateKey) ?? 0,
      progress: getMissionProgress(future ? planned.map(mission => ({ ...mission, status: "PENDING" })) : planned),
      completedMissions: future ? [] : planned.filter(mission => mission.status === "COMPLETED").map(({ id, title, category }) => ({ id, title, category })),
    };
  });
}
export function percentage(completed: number, total: number) { return total ? Math.round(completed / total * 100) : 0; }
export function summarizeWeek(days: AnalyticsDay[], records: ActivityRecords): WeekSummary {
  const keys = new Set(days.filter(day => day.temporal !== "FUTURE").map(day => day.dateKey));
  const sessions = new Map<string, number>();
  const categoryTotals = new Map<CategoryKey, number>();
  for (const slice of records.work) if (keys.has(slice.dateKey)) {
    sessions.set(slice.sessionId, (sessions.get(slice.sessionId) ?? 0) + slice.milliseconds);
    categoryTotals.set(slice.category, (categoryTotals.get(slice.category) ?? 0) + slice.milliseconds);
  }
  const types = new Map<string, number>();
  for (const event of records.distractions) if (keys.has(event.dateKey)) types.set(event.type, (types.get(event.type) ?? 0) + event.count);
  const sum = (get: (day: AnalyticsDay) => number) => days.reduce((total, day) => total + get(day), 0);
  const mustDoCompleted = sum(day => day.progress.mustDoCompleted), mustDoTotal = sum(day => day.progress.mustDoTotal);
  const optionalCompleted = sum(day => day.progress.optionalCompleted), optionalTotal = sum(day => day.progress.optionalTotal);
  const focusMilliseconds = sum(day => day.focusMilliseconds);
  const completedSessions = records.completedSessionDates.filter(date => keys.has(date)).length;
  return { focusMilliseconds, plannedMissions: sum(day => day.progress.overallTotal), completedMissions: sum(day => day.progress.overallCompleted),
    mustDoCompleted, mustDoTotal, mustDoPercentage: percentage(mustDoCompleted, mustDoTotal),
    optionalCompleted, optionalTotal, optionalPercentage: percentage(optionalCompleted, optionalTotal),
    xp: sum(day => day.xp), distractions: sum(day => day.distractions), workSessionCount: sessions.size,
    averageSessionMilliseconds: sessions.size ? focusMilliseconds / sessions.size : null, completedSessions,
    dsaMissionsCompleted: sum(day => day.completedMissions.filter(mission => mission.category === "DSA").length),
    hasActivity: completedSessions > 0 || days.some(day => day.progress.overallTotal > 0 || day.focusMilliseconds > 0 || day.xpEntries > 0 || day.distractions > 0),
    consistency: { strong: days.filter(day => day.finalTier === "STRONG DAY").length, productive: days.filter(day => day.finalTier === "PRODUCTIVE DAY").length,
      saved: days.filter(day => day.finalTier === "SAVED DAY").length, lost: days.filter(day => day.finalTier === "LOST DAY").length,
      finalized: days.filter(day => day.temporal === "PAST").length },
    categories: [...Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[], "UNASSIGNED" as const].map(category => ({ category, milliseconds: categoryTotals.get(category) ?? 0 })),
    distractionTypes: (Object.keys(DISTRACTION_TYPES) as (keyof typeof DISTRACTION_TYPES)[]).map(type => ({ type, count: types.get(type) ?? 0 })),
  };
}
export function compareMetric(current: number, previous: number | null, hasPreviousData: boolean) {
  return { previous, difference: hasPreviousData && previous !== null ? current - previous : null };
}
export function formatDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), rest = seconds % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m${rest ? ` ${rest}s` : ""}`;
  return seconds ? `${seconds}s` : "0m";
}
