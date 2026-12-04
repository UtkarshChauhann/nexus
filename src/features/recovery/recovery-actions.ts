"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createRecoveryService, RecoveryError } from "./recovery-service";
import type { RecoveryPreview, RecoveryResult } from "./recovery-schemas";

const service = createRecoveryService(prisma);
function failure(error: unknown): RecoveryResult & { ok: false } {
  if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? "Check the recovery fields." };
  if (error instanceof RecoveryError) return { ok: false, message: error.message };
  console.error("Recovery request failed. No input or connection details logged.");
  return { ok: false, uncertain: true, message: "The change was not confirmed. Retry the same activation safely, or reload Today to check its status." };
}
export async function previewRecoveryAction(): Promise<{ ok: true; preview: RecoveryPreview } | { ok: false; message: string }> {
  try { return { ok: true, preview: await service.preview() }; }
  catch (error) { return failure(error); }
}
export async function activateRecoveryAction(input: unknown): Promise<RecoveryResult> {
  let id: string;
  try { id = (await service.activate(input)).id; }
  catch (error) { return failure(error); }
  for (const path of ["/today", "/week", "/focus", "/reviews"]) revalidatePath(path);
  return { ok: true, id, message: "Recovery Mode is ready. Start with one small win." };
}
