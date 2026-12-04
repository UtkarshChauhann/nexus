import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getStudyDay, shiftStudyDate } from "@/lib/dates";
import { calculateStreaks } from "@/features/progression/xp-policy";
import { buildAnalyticsDays, heatmapPeriod, summarizeWeek, weeklyPeriod } from "./analytics-policy";
import type { ActivityRecords, CategoryKey } from "./analytics-types";

/** Read-only, bounded bulk queries. No per-cell queries or persisted derived totals. */
export function createAnalyticsService(db: PrismaClient, clock: () => Date = () => new Date()) {
  async function records(tx: Prisma.TransactionClient, start: string, end: string, today: string, now: Date, includeStreak = false): Promise<ActivityRecords> {
    const lastActivityDate = end < today ? end : today;
    const activityDates = { gte: start, lte: lastActivityDate };
    const workWhere = { dateKey: activityDates, kind: "WORK" as const, endedAt: { lte: now } };
    const [missions, xp, work, distractions, sessions, completed] = await Promise.all([
      tx.mission.findMany({ where: { dateKey: { gte: start, lte: end }, deletedAt: null, droppedAt: null },
        select: { id: true, title: true, category: true, priority: true, status: true, dateKey: true }, orderBy: [{ dateKey: "asc" }, { createdAt: "asc" }, { id: "asc" }] }),
      tx.xpTransaction.groupBy({ by: ["dateKey"], where: { dateKey: includeStreak ? { lte: today } : activityDates }, _sum: { amount: true }, _count: { _all: true } }),
      tx.focusInterval.groupBy({ by: ["dateKey", "sessionId"], where: workWhere, _sum: { activeMilliseconds: true } }),
      tx.distraction.groupBy({ by: ["dateKey", "type"], where: { dateKey: activityDates }, _count: { _all: true } }),
      tx.focusSession.findMany({ where: { intervals: { some: workWhere } }, select: { id: true, mission: { select: { category: true } } } }),
      tx.focusSession.findMany({ where: { status: "COMPLETED", endedAt: {
        gte: new Date(`${start}T00:00:00+05:30`), lt: new Date(`${shiftStudyDate(lastActivityDate, 1)}T00:00:00+05:30`), lte: now,
      } }, select: { endedAt: true } }),
    ]);
    const categories = new Map<string, CategoryKey>(sessions.map(session => [session.id, session.mission.category]));
    return { missions, xp: xp.map(day => ({ dateKey: day.dateKey, xp: day._sum.amount ?? 0, entries: day._count._all })),
      work: work.map(group => ({ dateKey: group.dateKey, sessionId: group.sessionId, milliseconds: group._sum.activeMilliseconds ?? 0, category: categories.get(group.sessionId) ?? "UNASSIGNED" })),
      distractions: distractions.map(group => ({ dateKey: group.dateKey, type: group.type, count: group._count._all })),
      completedSessionDates: completed.flatMap(session => session.endedAt ? [getStudyDay(session.endedAt).key] : []),
    };
  }
  return {
    async heatmap(anchor?: string) {
      const now = clock(), today = getStudyDay(now).key;
      const period = heatmapPeriod(anchor ?? today, today);
      return db.$transaction(async tx => {
        const data = await records(tx, period.start, period.end, today, now);
        return { today, period, days: buildAnalyticsDays(period.dates, data, today) };
      });
    },
    async weekly(anchor?: string) {
      const now = clock(), today = getStudyDay(now).key;
      const period = weeklyPeriod(anchor ?? today);
      const previousPeriod = period.previous ? weeklyPeriod(period.previous) : null;
      return db.$transaction(async tx => {
        const data = await records(tx, previousPeriod?.start ?? period.start, period.end, today, now, true);
        const days = buildAnalyticsDays(period.dates, data, today);
        const previousDays = previousPeriod ? buildAnalyticsDays(previousPeriod.dates, data, today) : [];
        return { today, period, previousPeriod, days, current: summarizeWeek(days, data), previous: previousPeriod ? summarizeWeek(previousDays, data) : null,
          streak: calculateStreaks(data.xp, today), future: period.start > today, inProgress: period.start <= today && period.end >= today };
      });
    },
  };
}
export type WeeklyAnalytics = Awaited<ReturnType<ReturnType<typeof createAnalyticsService>["weekly"]>>;
