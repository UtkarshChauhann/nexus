import "server-only";
import { z } from "zod";
import type { Mission, Prisma, PrismaClient } from "@/generated/prisma/client";
import { getStudyDay } from "@/lib/dates";
import { withWriteTransaction } from "@/lib/transactions";
import { createMissionSchema, missionIdSchema, studyDateSchema } from "./mission-schemas";
import { checkMissionCapacity, rescheduleMission } from "./mission-service";

export class PlanningError extends Error {}
const idSchema = z.strictObject({ id: missionIdSchema });
const moveSchema = idSchema.extend({ dateKey: studyDateSchema, carryForward: z.boolean().default(false) });
const replaceSchema = z.strictObject({ id: missionIdSchema, requestId: z.uuid(), mission: createMissionSchema });

export function createPlanningService(db: PrismaClient, clock: () => Date = () => new Date()) {
  async function pending(tx: Prisma.TransactionClient, id: string) {
    const mission = await tx.mission.findUnique({ where: { id } });
    if (!mission || mission.deletedAt || mission.droppedAt) throw new PlanningError("This pending mission is no longer on the board. Refresh to see its saved state.");
    if (mission.status !== "PENDING") throw new PlanningError("These planning actions apply only to pending missions. Completed work is protected.");
    if (await tx.focusSession.findFirst({ where: { missionId: id, openSlot: 1 }, select: { id: true } })) throw new PlanningError("This mission has an open Focus session. End that session before moving, dropping or replacing it.");
    return mission;
  }
  return {
    async move(input: unknown) {
      const data = moveSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const mission = await pending(tx, data.id);
        if (data.dateKey === mission.dateKey) return mission;
        if (data.carryForward && (data.dateKey <= getStudyDay(clock()).key || data.dateKey <= mission.dateKey)) throw new PlanningError("Carry Forward needs a date after today and the mission's current date. Use Reschedule to move to today or an earlier date.");
        return rescheduleMission(tx, mission, data.dateKey);
      });
    },
    async drop(input: unknown) {
      const { id } = idSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const before = await tx.mission.findUnique({ where: { id } });
        if (before && !before.deletedAt && before.status === "PENDING" && before.droppedAt) return before;
        await pending(tx, id);
        return tx.mission.update({ where: { id }, data: { droppedAt: clock() } });
      });
    },
    async replace(input: unknown): Promise<Mission> {
      const data = replaceSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const previous = await tx.mission.findUnique({ where: { replacementRequestId: data.requestId } });
        if (previous) {
          if (previous.id !== data.id || !previous.replacedByMissionId) throw new PlanningError("This replacement request was already used for another mission.");
          return tx.mission.findUniqueOrThrow({ where: { id: previous.replacedByMissionId } });
        }
        const original = await pending(tx, data.id);
        if (original.title === data.mission.title) throw new PlanningError("Give the replacement a different title. Use Edit to change the same mission.");
        await checkMissionCapacity(tx, data.mission.dateKey, data.mission.priority, original.id);
        await tx.mission.update({ where: { id: original.id }, data: { droppedAt: clock() } });
        const replacement = await tx.mission.create({ data: data.mission });
        await tx.mission.update({ where: { id: original.id }, data: { replacementRequestId: data.requestId, replacedByMissionId: replacement.id } });
        return replacement;
      });
    },
  };
}
