import { z } from "zod";
import { missionIdSchema } from "@/features/missions/mission-schemas";
import { transitionFocusSchema } from "@/features/focus/focus-schemas";

export const PARKING_CATEGORIES = { LEARNING_IDEA: "Learning idea", RESEARCH: "Research", JOB_OPPORTUNITY: "Job opportunity", PERSONAL: "Personal", OTHER: "Other" } as const;
const fields = {
  title: z.string().trim().min(1, "Write a short thought.").max(200, "Keep the thought to 200 characters."),
  category: z.enum(Object.keys(PARKING_CATEGORIES) as [keyof typeof PARKING_CATEGORIES, ...(keyof typeof PARKING_CATEGORIES)[]]).default("OTHER"),
};
export const createParkingSchema = z.strictObject({ ...fields, requestId: z.uuid(), focus: transitionFocusSchema.optional() });
export const updateParkingSchema = z.strictObject({ ...fields, id: missionIdSchema });
export const parkingIdSchema = z.strictObject({ id: missionIdSchema });
export const reviewParkingSchema = parkingIdSchema.extend({ reviewed: z.boolean() });
export const archiveParkingSchema = parkingIdSchema.extend({ archived: z.boolean() });
export const PARKING_FILTERS = { UNREVIEWED: "Unreviewed", REVIEWED: "Reviewed", ARCHIVED: "Archived", ALL: "All thoughts" } as const;
export const parkingFilterSchema = z.enum(["UNREVIEWED", "REVIEWED", "ARCHIVED", "ALL"]);
export type ParkingItem = {
  id: string; title: string; category: keyof typeof PARKING_CATEGORIES; createdAt: string;
  reviewedAt: string | null; archivedAt: string | null; sourceFocusSessionId: string | null;
};
export type ParkingActionResult = { ok: true; id: string; message: string } | { ok: false; message: string; uncertain?: boolean };
