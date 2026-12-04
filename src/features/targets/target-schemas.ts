import { z } from "zod";
import { missionIdSchema, studyDateSchema } from "@/features/missions/mission-schemas";

export const TARGET_PRIORITIES = { HIGH: "High", MEDIUM: "Medium", LOW: "Low" } as const;
export const TARGET_STATUSES = { PREPARING: "Preparing", ASSESSMENT: "Assessment", INTERVIEW: "Interview", OFFERED: "Offered", CLOSED: "Closed" } as const;
export const STAGE_STATUSES = { PENDING: "Pending", IN_PROGRESS: "In progress", COMPLETED: "Completed", SKIPPED: "Skipped" } as const;
const notesSchema = z.string().trim().max(4000, "Keep notes to 4,000 characters or fewer.").default("").transform(value => value || null);
export const createTargetSchema = z.strictObject({
  company: z.string().trim().min(1, "Enter a company name.").max(100, "Keep the company name to 100 characters."),
  role: z.string().trim().min(1, "Enter a role.").max(140, "Keep the role to 140 characters."),
  expectedDate: z.union([studyDateSchema, z.literal("")]).default("").transform(value => value || null),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]),
  status: z.enum(["PREPARING", "ASSESSMENT", "INTERVIEW", "OFFERED", "CLOSED"]),
  isActive: z.boolean().default(false),
  notes: notesSchema,
});
export const updateTargetSchema = createTargetSchema.extend({ id: missionIdSchema });
export const targetIdSchema = z.strictObject({ id: missionIdSchema });
export const createStageSchema = z.strictObject({
  placementTargetId: missionIdSchema,
  name: z.string().trim().min(1, "Name this assessment stage.").max(140, "Keep the stage name to 140 characters."),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "SKIPPED"]),
  notes: notesSchema,
});
export const updateStageSchema = createStageSchema.extend({ id: missionIdSchema });
export const stageStatusSchema = z.strictObject({ id: missionIdSchema, placementTargetId: missionIdSchema, status: createStageSchema.shape.status });
export const reorderStageSchema = z.strictObject({ id: missionIdSchema, placementTargetId: missionIdSchema, direction: z.enum(["UP", "DOWN"]) });
export const starterTemplateSchema = z.strictObject({});

export type StageItem = { id: string; placementTargetId: string; name: string; position: number; status: keyof typeof STAGE_STATUSES; completedAt: string | null; notes: string | null };
export type TargetItem = z.infer<typeof createTargetSchema> & { id: string; stages: StageItem[] };
export type TargetActionResult = { ok: true; message: string } | { ok: false; message: string };

export function getStageProgress(stages: ReadonlyArray<{ status: StageItem["status"] }>) {
  const skipped = stages.filter(stage => stage.status === "SKIPPED").length;
  const total = stages.length - skipped;
  const completed = stages.filter(stage => stage.status === "COMPLETED").length;
  return { total, completed, skipped, percentage: total ? Math.round(completed / total * 100) : 0 };
}
