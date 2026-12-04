import "server-only";
import { createHash } from "node:crypto";
import type { Mission, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { getStudyDay } from "@/lib/dates";
import { DAILY_LIMITS, studyDateSchema } from "@/features/missions/mission-schemas";
import { toMissionItem } from "@/features/missions/mission-service";
import { activateRecoverySchema, DEFAULT_RECOVERY, recoveryDefaultsSchema, type RecoveryPreview } from "./recovery-schemas";

export class RecoveryError extends Error {}
const activeWhere = (dateKey: string) => ({ dateKey, deletedAt: null, droppedAt: null });
// Includes edits, completion, deletion and newly-added missions since the preview.
function version(missions: Mission[]) {
  return createHash("sha256").update(JSON.stringify([...missions].sort((a, b) => a.id.localeCompare(b.id)))).digest("hex");
}

export function createRecoveryService(db: PrismaClient, clock: () => Date = () => new Date()) {
  return {
    async preview(): Promise<RecoveryPreview> {
      return db.$transaction(async tx => {
        const dateKey = getStudyDay(clock()).key;
        const missions = await tx.mission.findMany({ where: activeWhere(dateKey), orderBy: { createdAt: "asc" } });
        const settings = await tx.appSettings.findUnique({ where: { id: 1 } });
        const open = await tx.focusSession.findUnique({ where: { openSlot: 1 } });
        const target = await tx.placementTarget.findFirst({ where: { isActive: true, deletedAt: null } });
        return { dateKey, expectedVersion: version(missions), missions: missions.map(toMissionItem),
          defaults: recoveryDefaultsSchema.parse(settings?.recoveryDefaults ?? DEFAULT_RECOVERY),
          openMissionId: open?.missionId ?? null, target: target ? `${target.company} · ${target.role}` : null };
      });
    },
    async get(input: string) {
      return db.recoveryPlan.findUnique({ where: { dateKey: studyDateSchema.parse(input) }, include: {
        missions: { orderBy: { createdAt: "asc" } }, replacedMissions: { orderBy: { createdAt: "asc" } },
      } });
    },
    async activate(input: unknown) {
      const data = activateRecoverySchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const existing = await tx.recoveryPlan.findUnique({ where: { dateKey: data.dateKey } });
        if (existing) return existing; // One activation per day, including retry after midnight.
        const now = clock();
        if (data.dateKey !== getStudyDay(now).key) throw new RecoveryError("The study date has changed. Close this preview and reopen Save My Day for today.");
        const current = await tx.mission.findMany({ where: activeWhere(data.dateKey) });
        if (version(current) !== data.expectedVersion) throw new RecoveryError("Your mission board changed since this preview. Close and reopen Save My Day to review the current plan.");
        const replacements = data.replaceIds.map(id => {
          const mission = current.find(item => item.id === id);
          if (!mission || mission.status !== "PENDING") throw new RecoveryError("Only pending missions on today's board can be explicitly replaced. Completed work is preserved.");
          return mission;
        });
        const open = await tx.focusSession.findUnique({ where: { openSlot: 1 } });
        if (open && data.replaceIds.includes(open.missionId)) throw new RecoveryError("A selected mission has an open Focus session. Resolve or end that session in Focus before replacing it.");
        const remaining = current.filter(mission => !data.replaceIds.includes(mission.id));
        if (remaining.filter(mission => mission.priority === "MUST_DO").length + data.missions.length > DAILY_LIMITS.MUST_DO) throw new RecoveryError("There is not enough Must-Do capacity. Select fewer recovery missions or explicitly replace pending Must-Do missions. Completed missions keep their slots.");
        // A snapshot retains original context even if a generated mission is later edited/deleted.
        const plan = await tx.recoveryPlan.create({ data: { dateKey: data.dateKey, activatedAt: now,
          configurationSnapshot: { missions: data.missions, replaced: replacements.map(mission => ({
            id: mission.id, title: mission.title, category: mission.category, dateKey: mission.dateKey,
            priority: mission.priority, estimatedMinutes: mission.estimatedMinutes, updatedAt: mission.updatedAt.toISOString(),
          })) } } });
        await tx.mission.updateMany({ where: { id: { in: data.replaceIds } }, data: { droppedAt: now, replacedByRecoveryId: plan.id } });
        for (const mission of data.missions) await tx.mission.create({ data: {
          ...mission, dateKey: data.dateKey, priority: "MUST_DO", recoveryPlanId: plan.id,
        } });
        return plan;
      });
    },
  };
}
