import { z } from "zod";
import { studyDateSchema } from "@/features/missions/mission-schemas";

const shortText = z.string().trim().max(1000, "Keep each reflection to 1,000 characters.").default("");
export const saveReviewSchema = z.strictObject({
  dateKey: studyDateSchema,
  wentWell: shortText,
  biggestDistraction: z.string().trim().max(200, "Keep the distraction to 200 characters.").default(""),
  improvementTomorrow: shortText,
  notes: shortText,
});
export type ReviewFields = z.infer<typeof saveReviewSchema>;
export type ReviewResult = { ok: true; message: string; updatedAt: string } | { ok: false; message: string };
