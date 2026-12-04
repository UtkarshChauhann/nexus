import { z } from "zod";
import { focusTemplateSchema } from "@/features/focus/focus-policy";
import { rewardConfigurationSchema } from "@/features/progression/xp-policy";
import { recoveryDefaultsSchema } from "@/features/recovery/recovery-schemas";

// Settings keeps the full three-mission default. Activation can still select fewer.
export const settingsUpdateSchema = z.discriminatedUnion("section", [
  z.strictObject({ section: z.literal("focus"), value: focusTemplateSchema }),
  z.strictObject({ section: z.literal("rewards"), value: rewardConfigurationSchema }),
  z.strictObject({ section: z.literal("recovery"), value: recoveryDefaultsSchema.length(3, "Keep three recovery mission templates.") }),
]);
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;
export type SettingsResult = { ok: boolean; message: string };
