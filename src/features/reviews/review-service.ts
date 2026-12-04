import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { getStudyDay } from "@/lib/dates";
import { getMissionProgress, studyDateSchema } from "@/features/missions/mission-schemas";
import { DISTRACTION_TYPES } from "@/features/distractions/distraction-schemas";
import { saveReviewSchema } from "./review-schemas";

export class ReviewError extends Error {}
export function createReviewService(db: PrismaClient, clock: () => Date = () => new Date()) {
  function reviewDate(input: unknown) {
    const dateKey = studyDateSchema.parse(input);
    if (dateKey > getStudyDay(clock()).key) throw new ReviewError("Choose today or a previous study date for Daily Review.");
    return dateKey;
  }
  return {
    async day(input: unknown) {
      const dateKey = reviewDate(input);
      return db.$transaction(async tx => {
        const review = await tx.dailyReview.findUnique({ where: { dateKey } });
        const missions = await tx.mission.findMany({ where: { dateKey, deletedAt: null, droppedAt: null } });
        const work = await tx.focusInterval.aggregate({ where: { dateKey, kind: "WORK" }, _sum: { activeMilliseconds: true } });
        const xp = await tx.xpTransaction.aggregate({ where: { dateKey }, _sum: { amount: true } });
        const groups = await tx.distraction.groupBy({ by: ["type"], where: { dateKey }, _count: { _all: true } });
        const order = Object.keys(DISTRACTION_TYPES);
        groups.sort((a, b) => b._count._all - a._count._all || order.indexOf(a.type) - order.indexOf(b.type));
        return { dateKey, review, progress: getMissionProgress(missions), focusSeconds: Math.floor((work._sum.activeMilliseconds ?? 0) / 1000),
          xp: xp._sum.amount ?? 0, distractionCount: groups.reduce((sum, group) => sum + group._count._all, 0),
          suggestedDistraction: groups[0] ? DISTRACTION_TYPES[groups[0].type] : "" };
      });
    },
    async recent() {
      return db.dailyReview.findMany({ where: { dateKey: { lte: getStudyDay(clock()).key } },
        select: { dateKey: true }, orderBy: { dateKey: "desc" }, take: 60 });
    },
    async save(input: unknown) {
      const data = saveReviewSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        reviewDate(data.dateKey);
        const existing = await tx.dailyReview.findUnique({ where: { dateKey: data.dateKey } });
        if (existing && existing.wentWell === data.wentWell && existing.biggestDistraction === data.biggestDistraction && existing.improvementTomorrow === data.improvementTomorrow && existing.notes === data.notes) return existing;
        return tx.dailyReview.upsert({ where: { dateKey: data.dateKey }, create: data, update: data });
      });
    },
  };
}
