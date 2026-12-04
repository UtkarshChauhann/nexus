"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createMissionService, MissionError } from "./mission-service";
import type { MissionActionResult } from "./mission-schemas";
import type { Mission } from "@/generated/prisma/client";
import { createPlanningService, PlanningError } from "./planning-service";

const service = createMissionService(prisma);

async function mutate(operation: () => Promise<Mission>, message: string): Promise<MissionActionResult> {
  let mission: Mission;
  try {
    // Service entrypoints parse their own strict Zod schemas before any write.
    mission = await operation();
  } catch (error) {
    if (error instanceof z.ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of error.issues) {
        const field = String(issue.path[0] ?? "form");
        (fieldErrors[field] ??= []).push(issue.message);
      }
      return { ok: false, message: error.issues[0]?.message ?? "Check the mission fields.", fieldErrors };
    }
    if (error instanceof MissionError || error instanceof PlanningError) return { ok: false, message: error.message };
    // Busy/transaction conflicts are safe failures: never retry as an unguarded write.
    if (/busy|locked|P2034|P2028|timed out/i.test(String(error))) {
      return { ok: false, message: "The database is busy. Wait a moment and try again; your form values are kept." };
    }
    console.error("Mission mutation failed. No input or connection details logged.");
    return { ok: false, message: "Could not save this change. Your entries are kept. Please try again." };
  }
  revalidatePath("/today");
  revalidatePath("/week");
  revalidatePath("/reviews");
  revalidatePath("/analytics");
  revalidatePath("/heatmap");
  return { ok: true, id: mission.id, dateKey: mission.dateKey, message };
}

export async function createMissionAction(input: unknown) {
  return mutate(() => service.create(input), "Mission created.");
}
export async function updateMissionAction(input: unknown) {
  return mutate(() => service.update(input), "Mission updated.");
}
export async function completeMissionAction(input: unknown) {
  return mutate(() => service.complete(input), "Mission completed.");
}
export async function reopenMissionAction(input: unknown) {
  return mutate(() => service.reopen(input), "Mission reopened.");
}
export async function deleteMissionAction(input: unknown) {
  return mutate(() => service.delete(input), "Mission deleted.");
}
export async function rescheduleMissionAction(input: unknown) {
  return mutate(() => service.reschedule(input), "Mission rescheduled.");
}
export async function movePendingMissionAction(input: unknown) { return mutate(() => createPlanningService(prisma).move(input), "Mission moved."); }
export async function dropPendingMissionAction(input: unknown) { return mutate(() => createPlanningService(prisma).drop(input), "Mission deliberately dropped. Its history is kept."); }
export async function replacePendingMissionAction(input: unknown) { return mutate(() => createPlanningService(prisma).replace(input), "Mission replaced. The original history is kept."); }
