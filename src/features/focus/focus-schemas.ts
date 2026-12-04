import { z } from "zod";
import { missionIdSchema } from "@/features/missions/mission-schemas";
import { focusTemplateSchema, type FocusPlan } from "./focus-policy";

export const startFocusSchema = z.strictObject({ missionId: missionIdSchema, template: focusTemplateSchema.optional() });
export const recoverFocusSchema = z.strictObject({ id: missionIdSchema, ownerId: z.uuid() });
export const transitionFocusSchema = recoverFocusSchema.extend({ revision: z.number().int().nonnegative() });
export const pauseFocusSchema = transitionFocusSchema.extend({ reason: z.enum(["MANUAL", "BACKGROUND", "LEFT"]).default("MANUAL") });
export const focusIdSchema = z.strictObject({ id: missionIdSchema });
export type FocusCaptureContext = z.infer<typeof transitionFocusSchema>;

export type FocusView = {
  id: string; missionId: string; missionTitle: string; missionDescription: string | null;
  status: "RUNNING" | "PAUSED" | "READY" | "COMPLETED" | "ENDED_EARLY" | "INTERRUPTED";
  ownerId: string | null; revision: number; currentIntervalIndex: number;
  intervalElapsedMilliseconds: number; plan: FocusPlan; focusedSeconds: number;
  plannedWorkSeconds: number; plannedBreakSeconds: number; pauseReason: string | null;
  startedAt: string; endedAt: string | null; serverNow: string; checkpointAt: string | null;
  distractionSummary?: { total: number; mostCommon: string | null };
};
export type FocusActionResult = { ok: true; session: FocusView; message: string; conflict?: boolean } | { ok: false; message: string };
export const isFocusOpen = (status: FocusView["status"]) => status === "RUNNING" || status === "PAUSED" || status === "READY";
