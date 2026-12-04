import { z } from "zod";
import { createMissionSchema, missionIdSchema, studyDateSchema, type MissionItem } from "@/features/missions/mission-schemas";

export const recoveryMissionSchema = createMissionSchema.pick({ title: true, category: true, estimatedMinutes: true });
export const recoveryDefaultsSchema = z.array(recoveryMissionSchema).min(1).max(3);
export const DEFAULT_RECOVERY = recoveryDefaultsSchema.parse([
  { title: "DSA — Solve one familiar problem", category: "DSA", estimatedMinutes: 20 },
  { title: "Core CS — Revise one important topic", category: "CORE_CS", estimatedMinutes: 20 },
  { title: "Interview — Explain one answer aloud", category: "INTERVIEW", estimatedMinutes: 10 },
]);
export const activateRecoverySchema = z.strictObject({
  dateKey: studyDateSchema,
  expectedVersion: z.string().regex(/^[a-f0-9]{64}$/, "Reload the recovery preview before activating."),
  replaceIds: z.array(missionIdSchema).max(5).refine(ids => new Set(ids).size === ids.length, "Choose each replacement only once."),
  missions: recoveryDefaultsSchema,
});
export type RecoveryDraft = z.infer<typeof recoveryMissionSchema>;
export type RecoveryPreview = {
  dateKey: string; expectedVersion: string; defaults: RecoveryDraft[];
  missions: MissionItem[]; openMissionId: string | null; target: string | null;
};
export type RecoveryResult = { ok: true; id: string; message: string } | { ok: false; message: string; uncertain?: boolean };
