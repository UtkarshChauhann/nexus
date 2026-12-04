"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { FocusCaptureError } from "@/features/focus/capture-context";
import type { CaptureActionResult } from "./distraction-schemas";
import { createDistractionService } from "./distraction-service";

export async function createDistractionAction(input: unknown): Promise<CaptureActionResult> {
  let id: string;
  try { id = (await createDistractionService(prisma).create(input)).id; }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? "Check this distraction." };
    if (error instanceof FocusCaptureError) return { ok: false, message: error.message };
    console.error("Distraction capture failed. No input or connection details logged.");
    return { ok: false, uncertain: true, message: "This save was not confirmed. Retry the same capture to check; the timer stays paused." };
  }
  revalidatePath("/focus");
  return { ok: true, id, message: "Distraction recorded. Resume when ready." };
}
