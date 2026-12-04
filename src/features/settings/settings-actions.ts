"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSettingsService } from "./settings-service";
import type { SettingsResult } from "./settings-schemas";

export async function saveSettingsAction(input: unknown): Promise<SettingsResult> {
  try { await createSettingsService(prisma).update(input); }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join(" ") };
    console.error("Settings save failed. No input or connection details logged.");
    return { ok: false, message: "The save was not confirmed. Your entries are kept; retry or refresh to check the saved defaults." };
  }
  for (const path of ["/settings", "/focus", "/today"]) revalidatePath(path);
  return { ok: true, message: "Defaults saved. Existing sessions, earned XP and recovery plans are unchanged." };
}
