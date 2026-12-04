import "server-only";
import type { Mission, Prisma, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { awardMissionXp, reverseMissionXp } from "@/features/progression/xp-service";
import {
  completeMissionSchema, createMissionSchema, DAILY_LIMITS, deleteMissionSchema,
  PRIORITY_LABELS, reopenMissionSchema, rescheduleMissionSchema, studyDateSchema,
  updateMissionSchema, type MissionItem, type MissionPriority,
} from "./mission-schemas";

export class MissionError extends Error {
  constructor(public readonly code: "LIMIT" | "NOT_FOUND", message: string) {
    super(message);
    this.name = "MissionError";
  }
}

export async function checkMissionCapacity(tx: Prisma.TransactionClient, dateKey: string, priority: MissionPriority, excludeId?: string) {
  const count = await tx.mission.count({ where: {
    dateKey, priority, deletedAt: null, droppedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}),
  } });
  const limit = DAILY_LIMITS[priority];
  if (count >= limit) throw new MissionError("LIMIT", `${dateKey} already has ${limit} ${PRIORITY_LABELS[priority]} missions. Choose another date or priority, or delete a mission to make room. Completed missions still use a slot.`);
}

/** Shared transaction-level rescheduling; callers hold the existing write lock. */
export async function rescheduleMission(tx: Prisma.TransactionClient, mission: Mission, dateKey: string) {
  await checkMissionCapacity(tx, dateKey, mission.priority, mission.id);
  if (dateKey === mission.dateKey) return mission;
  const captured = await reverseMissionXp(tx, mission, "Completed mission rescheduled");
  let updated = await tx.mission.update({ where: { id: mission.id }, data: { dateKey } });
  if (captured) {
    await awardMissionXp(tx, updated, new Date(), captured);
    updated = await tx.mission.findUniqueOrThrow({ where: { id: mission.id } });
  }
  return updated;
}

/** Injecting the client lets integration tests use only their isolated SQLite file. */
export function createMissionService(db: PrismaClient) {
  function write<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
    return withWriteTransaction(db, operation);
  }

  async function activeMission(tx: Prisma.TransactionClient, id: string) {
    const mission = await tx.mission.findUnique({ where: { id } });
    if (!mission || mission.deletedAt || mission.droppedAt) throw new MissionError("NOT_FOUND", "This mission is no longer available. Refresh the page.");
    return mission;
  }

  return {
    async listDay(input: string) {
      const dateKey = studyDateSchema.parse(input);
      return db.mission.findMany({ where: { dateKey, deletedAt: null, droppedAt: null }, orderBy: { createdAt: "asc" } });
    },
    async listRange(start: string, end: string) {
      return db.mission.findMany({ where: {
        dateKey: { gte: studyDateSchema.parse(start), lte: studyDateSchema.parse(end) }, deletedAt: null, droppedAt: null,
      }, orderBy: [{ dateKey: "asc" }, { createdAt: "asc" }] });
    },
    async create(input: unknown) {
      const data = createMissionSchema.parse(input);
      return write(async tx => {
        await checkMissionCapacity(tx, data.dateKey, data.priority);
        return tx.mission.create({ data });
      });
    },
    async update(input: unknown) {
      const { id, ...data } = updateMissionSchema.parse(input);
      return write(async tx => {
        const before = await activeMission(tx, id);
        await checkMissionCapacity(tx, data.dateKey, data.priority, id);
        // Completed category edits keep their captured reward until reopen/recomplete.
        const captured = before.dateKey !== data.dateKey
          ? await reverseMissionXp(tx, before, "Completed mission rescheduled") : null;
        let updated = await tx.mission.update({ where: { id }, data });
        if (captured) {
          await awardMissionXp(tx, updated, new Date(), captured);
          updated = await tx.mission.findUniqueOrThrow({ where: { id } });
        }
        return updated;
      });
    },
    async complete(input: unknown) {
      const { id } = completeMissionSchema.parse(input);
      return write(async tx => {
        const mission = await activeMission(tx, id);
        if (mission.status === "COMPLETED") return mission;
        const completedAt = new Date();
        await awardMissionXp(tx, mission, completedAt);
        return tx.mission.update({ where: { id }, data: { status: "COMPLETED", completedAt } });
      });
    },
    async reopen(input: unknown) {
      const { id } = reopenMissionSchema.parse(input);
      return write(async tx => {
        const mission = await activeMission(tx, id);
        if (mission.status === "PENDING") return mission;
        await reverseMissionXp(tx, mission, "Mission reopened");
        return tx.mission.update({ where: { id }, data: { status: "PENDING", completedAt: null } });
      });
    },
    async delete(input: unknown) {
      const { id } = deleteMissionSchema.parse(input);
      return write(async tx => {
        const mission = await tx.mission.findUnique({ where: { id } });
        if (!mission) throw new MissionError("NOT_FOUND", "This mission is no longer available. Refresh the page.");
        if (mission.deletedAt) return mission;
        await reverseMissionXp(tx, mission, "Mission deleted");
        return tx.mission.update({ where: { id }, data: { deletedAt: new Date() } });
      });
    },
    async reschedule(input: unknown) {
      const { id, dateKey } = rescheduleMissionSchema.parse(input);
      return write(async tx => {
        const mission = await activeMission(tx, id);
        return rescheduleMission(tx, mission, dateKey);
      });
    },
  };
}

export function toMissionItem(mission: Mission): MissionItem {
  const { id, title, description, notes, category, dateKey, priority, status, estimatedMinutes, completedAt } = mission;
  return { id, title, description, notes, category, dateKey, priority, status, estimatedMinutes, recovery: !!mission.recoveryPlanId, completedAt: completedAt?.toISOString() ?? null };
}
