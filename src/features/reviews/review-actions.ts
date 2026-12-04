"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createReviewService, ReviewError } from "./review-service";
import type { ReviewResult } from "./review-schemas";
import { createWeeklyReviewService } from "./weekly-review-service";

export async function saveReviewAction(input: unknown): Promise<ReviewResult> {
  let updatedAt: string;
  try { updatedAt = (await createReviewService(prisma).save(input)).updatedAt.toISOString(); }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? "Check the review fields." };
    if (error instanceof ReviewError) return { ok: false, message: error.message };
    console.error("Daily review save failed. No input or connection details logged.");
    return { ok: false, message: "The save was not confirmed. Your responses are kept; retry to save this review." };
  }
  revalidatePath("/reviews");
  revalidatePath("/today");
  return { ok: true, message: "Daily review saved. One clear day at a time.", updatedAt };
}
export async function saveWeeklyReviewAction(input: unknown): Promise<ReviewResult> {
  let updatedAt: string;
  try { updatedAt = (await createWeeklyReviewService(prisma).save(input)).updatedAt.toISOString(); }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? "Check the review fields." };
    if (error instanceof ReviewError) return { ok: false, message: error.message };
    console.error("Weekly review save failed. No input or connection details logged.");
    return { ok: false, message: "The weekly save was not confirmed. Your responses are kept; retry to save." };
  }
  revalidatePath("/reviews");
  return { ok: true, message: "Weekly review saved.", updatedAt };
}
