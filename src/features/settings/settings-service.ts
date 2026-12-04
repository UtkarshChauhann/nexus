import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { DEFAULT_FOCUS_TEMPLATE, focusTemplateSchema } from "@/features/focus/focus-policy";
import { DEFAULT_REWARDS, rewardConfigurationSchema } from "@/features/progression/xp-policy";
import { createProgressionService } from "@/features/progression/xp-service";
import { DEFAULT_RECOVERY, recoveryDefaultsSchema } from "@/features/recovery/recovery-schemas";
import { settingsUpdateSchema } from "./settings-schemas";

export function createSettingsService(db: PrismaClient) {
  return {
    async get() {
      const settings = await db.appSettings.findUnique({ where: { id: 1 } });
      return {
        focus: focusTemplateSchema.parse(settings?.focusTemplate ?? DEFAULT_FOCUS_TEMPLATE),
        rewards: rewardConfigurationSchema.parse(settings?.missionRewards ?? DEFAULT_REWARDS),
        recovery: recoveryDefaultsSchema.parse(settings?.recoveryDefaults ?? DEFAULT_RECOVERY),
      };
    },
    async update(input: unknown) {
      const data = settingsUpdateSchema.parse(input);
      if (data.section === "rewards") {
        await createProgressionService(db).updateRewards(data.value);
      } else {
        const update = data.section === "focus" ? { focusTemplate: data.value } : { recoveryDefaults: data.value };
        await withWriteTransaction(db, tx => tx.appSettings.upsert({ where: { id: 1 }, create: update, update }));
      }
    },
  };
}
