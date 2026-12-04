import { z } from "zod";
import { isStudyDateKey } from "@/lib/dates";

export const CATEGORY_LABELS = {
  DSA: "DSA",
  CORE_CS: "Core CS",
  DEVELOPMENT: "Development",
  PROJECTS: "Projects",
  INTERVIEW: "Interview",
  SPOKEN_ENGLISH: "Spoken English",
  BEHAVIORAL_HR: "Behavioral / HR",
  JOB_APPLICATIONS: "Job applications",
  COLLEGE: "College",
  OTHER: "Other",
} as const;

export const DAILY_LIMITS = { MUST_DO: 3, OPTIONAL: 2 } as const;
export const PRIORITY_LABELS = { MUST_DO: "Must-Do", OPTIONAL: "Optional" } as const;

export const studyDateSchema = z.string().refine(isStudyDateKey, "Choose a valid calendar date in YYYY-MM-DD format (years 0001–9999).");
export const missionIdSchema = z.string().trim().regex(/^c[a-z0-9]{24,31}$/, "This mission ID is invalid. Reload the page and try again.");
export const missionPrioritySchema = z.enum(["MUST_DO", "OPTIONAL"], { error: "Choose Must-Do or Optional." });
export const missionStatusSchema = z.enum(["PENDING", "COMPLETED"]);
export const missionCategorySchema = z.enum(Object.keys(CATEGORY_LABELS) as [keyof typeof CATEGORY_LABELS, ...(keyof typeof CATEGORY_LABELS)[]], { error: "Choose a supported category." });

export const createMissionSchema = z.strictObject({
  title: z.string().trim().min(1, "Give your mission a title.").max(120, "Keep the title to 120 characters or fewer."),
  description: z.string().trim().max(2000, "Keep the description to 2,000 characters or fewer.").default("").transform(value => value || null),
  category: missionCategorySchema,
  dateKey: studyDateSchema,
  priority: missionPrioritySchema,
  estimatedMinutes: z.number().int("Use a whole number of minutes.").min(1, "Estimate at least 1 minute.").max(480, "Keep one mission to 480 minutes or fewer."),
  notes: z.string().trim().max(4000, "Keep notes to 4,000 characters or fewer.").default("").transform(value => value || null),
});

export const updateMissionSchema = createMissionSchema.extend({ id: missionIdSchema });
export const completeMissionSchema = z.strictObject({ id: missionIdSchema });
export const reopenMissionSchema = z.strictObject({ id: missionIdSchema });
export const deleteMissionSchema = z.strictObject({ id: missionIdSchema });
export const rescheduleMissionSchema = z.strictObject({ id: missionIdSchema, dateKey: studyDateSchema });

export type MissionPriority = z.infer<typeof missionPrioritySchema>;
export type MissionItem = z.infer<typeof createMissionSchema> & {
  id: string;
  status: z.infer<typeof missionStatusSchema>;
  completedAt: string | null;
  recovery?: boolean;
};

export type MissionActionResult =
  | { ok: true; id: string; message: string; dateKey: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

export function getMissionProgress(missions: ReadonlyArray<{ priority: MissionPriority; status: string; deletedAt?: Date | string | null; droppedAt?: Date | string | null }>) {
  const active = missions.filter(mission => !mission.deletedAt && !mission.droppedAt);
  const mustDo = active.filter(mission => mission.priority === "MUST_DO");
  const optional = active.filter(mission => mission.priority === "OPTIONAL");
  const completed = (items: typeof active) => items.filter(mission => mission.status === "COMPLETED").length;
  const mustDoCompleted = completed(mustDo);
  return {
    mustDoCompleted,
    mustDoTotal: mustDo.length,
    optionalCompleted: completed(optional),
    optionalTotal: optional.length,
    overallCompleted: completed(active),
    overallTotal: active.length,
    mustDoPercentage: mustDo.length ? Math.round(mustDoCompleted / mustDo.length * 100) : 0,
  };
}
