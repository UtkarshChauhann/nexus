import "server-only";
import type { Mission, Prisma, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { calculateStreaks, DEFAULT_REWARDS, getDailyPerformance, getLevelInfo, rewardConfigurationSchema } from "./xp-policy";

export async function awardMissionXp(tx: Prisma.TransactionClient, mission: Mission, occurredAt: Date, captured?: { amount: number; category: Mission["category"] }) {
  if (mission.activeXpTransactionId) return mission.activeXpTransactionId;
  const settings = await tx.appSettings.findUnique({ where: { id: 1 } });
  const rewards = rewardConfigurationSchema.parse(settings?.missionRewards ?? DEFAULT_REWARDS);
  const category = captured?.category ?? mission.category;
  const amount = captured?.amount ?? rewards[category];
  const sequence = mission.rewardSequence + 1;
  const credit = await tx.xpTransaction.create({ data: {
    amount, category, sequence, sourceId: mission.id, kind: "AWARD", dateKey: mission.dateKey,
    occurredAt, reason: captured ? "Reward transferred to rescheduled study date" : `Mission completed: ${category}`,
  } });
  await tx.mission.update({ where: { id: mission.id }, data: { activeXpTransactionId: credit.id, rewardSequence: sequence } });
  return credit.id;
}

export async function reverseMissionXp(tx: Prisma.TransactionClient, mission: Mission, reason: string, occurredAt = new Date()) {
  if (!mission.activeXpTransactionId) return null;
  const credit = await tx.xpTransaction.findUniqueOrThrow({ where: { id: mission.activeXpTransactionId } });
  if (credit.kind !== "AWARD" || credit.sourceId !== mission.id) throw new Error("Invalid active mission reward identity.");
  await tx.xpTransaction.create({ data: {
    amount: -credit.amount, category: credit.category, sequence: credit.sequence,
    sourceId: mission.id, kind: "REVERSAL", dateKey: credit.dateKey, occurredAt,
    reason, reversalOfId: credit.id,
  } });
  await tx.mission.update({ where: { id: mission.id }, data: { activeXpTransactionId: null } });
  return credit;
}

export function createProgressionService(db: PrismaClient) {
  return {
    async updateRewards(input: unknown) {
      const rewards = rewardConfigurationSchema.parse(input);
      return withWriteTransaction(db, tx => tx.appSettings.upsert({ where: { id: 1 },
        create: { missionRewards: rewards }, update: { missionRewards: rewards },
      }));
    },
    async summary(today: string) {
      // One grouped database query gives a consistent ledger snapshot, including corrections.
      const groups = await db.xpTransaction.groupBy({ by: ["dateKey"], _sum: { amount: true }, orderBy: { dateKey: "asc" } });
      const days = groups.map(group => ({ dateKey: group.dateKey, xp: group._sum.amount ?? 0 }));
      const totalXP = days.reduce((total, day) => total + day.xp, 0);
      const todayXP = days.find(day => day.dateKey === today)?.xp ?? 0;
      return { ...getLevelInfo(totalXP), todayXP, performance: getDailyPerformance(todayXP, true), streak: calculateStreaks(days, today), days };
    },
  };
}
