import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { studyDateSchema } from "@/features/missions/mission-schemas";
import { getStudyDay, getStudyWeek } from "@/lib/dates";
import { withWriteTransaction } from "@/lib/transactions";
import { ReviewError } from "./review-service";

export const weekStartSchema = studyDateSchema.refine(value => {
  try { return getStudyWeek(value)[0] === value; } catch { return false; }
}, "Choose a Monday with a complete Monday–Sunday week.");
const text = z.string().trim().max(1000, "Keep each response to 1,000 characters.").default("");
export const saveWeeklyReviewSchema = z.strictObject({ weekStartDateKey: weekStartSchema, worked: text, didNotWork: text, biggestObstacle: text, nextWeekChange: text });
export type WeeklyReviewFields = z.infer<typeof saveWeeklyReviewSchema>;

export function createWeeklyReviewService(db: PrismaClient, clock: () => Date = () => new Date()) {
  function date(input: unknown) {
    const monday = weekStartSchema.parse(input);
    if (monday > getStudyWeek(getStudyDay(clock()).key)[0]) throw new ReviewError("Weekly Review is available for the current week and earlier weeks.");
    return monday;
  }
  return {
    get(input: unknown) { return db.weeklyReview.findUnique({ where: { weekStartDateKey: date(input) } }); },
    recent() { return db.weeklyReview.findMany({ where: { weekStartDateKey: { lte: getStudyWeek(getStudyDay(clock()).key)[0] } }, select: { weekStartDateKey: true }, orderBy: { weekStartDateKey: "desc" }, take: 30 }); },
    async save(input: unknown) {
      const data = saveWeeklyReviewSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        date(data.weekStartDateKey);
        const previous = await tx.weeklyReview.findUnique({ where: { weekStartDateKey: data.weekStartDateKey } });
        if (previous && previous.worked === data.worked && previous.didNotWork === data.didNotWork && previous.biggestObstacle === data.biggestObstacle && previous.nextWeekChange === data.nextWeekChange) return previous;
        return tx.weeklyReview.upsert({ where: { weekStartDateKey: data.weekStartDateKey }, create: data, update: data });
      });
    },
  };
}
