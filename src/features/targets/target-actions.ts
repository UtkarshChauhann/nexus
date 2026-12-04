"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createTargetService, TargetError } from "./target-service";
import type { TargetActionResult } from "./target-schemas";

const service = createTargetService(prisma);
async function mutate(operation: () => Promise<unknown>, message: string): Promise<TargetActionResult> {
  try { await operation(); }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues.map(issue => issue.message).join(" ") };
    if (error instanceof TargetError) return { ok: false, message: error.message };
    if (/busy|locked|P2034|P2028|timed out/i.test(String(error))) return { ok: false, message: "The database is busy. Wait a moment and retry; your entries are kept." };
    console.error("Placement mutation failed. No input or connection details logged.");
    return { ok: false, message: "Could not save this change. Your entries are kept. Please retry." };
  }
  revalidatePath("/targets");
  revalidatePath("/today");
  return { ok: true, message };
}
export async function createTargetAction(input: unknown) { return mutate(() => service.create(input), "Placement target created."); }
export async function updateTargetAction(input: unknown) { return mutate(() => service.update(input), "Placement target updated."); }
export async function activateTargetAction(input: unknown) { return mutate(() => service.activate(input), "Active target selected."); }
export async function archiveTargetAction(input: unknown) { return mutate(() => service.archive(input), "Placement target archived."); }
export async function addStageAction(input: unknown) { return mutate(() => service.addStage(input), "Assessment stage added."); }
export async function updateStageAction(input: unknown) { return mutate(() => service.updateStage(input), "Assessment stage updated."); }
export async function setStageStatusAction(input: unknown) { return mutate(() => service.setStageStatus(input), "Stage status saved."); }
export async function reorderStageAction(input: unknown) { return mutate(() => service.reorderStage(input), "Stage order saved."); }
export async function initializeStarterAction(input: unknown) {
  let message = "";
  const result = await mutate(async () => {
    const initialized = await service.initializeStarter(input);
    message = initialized.created ? "IBM starter added. All details can be edited." : initialized.target.deletedAt ? "The starter was already created and archived. No duplicate was added." : "The IBM starter already exists. No duplicate was added.";
  }, "Starter checked.");
  return result.ok ? { ...result, message } : result;
}
