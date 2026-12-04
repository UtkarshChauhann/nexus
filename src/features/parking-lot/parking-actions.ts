"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ParkingLotItem } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { FocusCaptureError } from "@/features/focus/capture-context";
import { createParkingService, ParkingError } from "./parking-service";
import type { ParkingActionResult } from "./parking-schemas";

const service = createParkingService(prisma);
async function mutate(operation: () => Promise<ParkingLotItem>, message: string): Promise<ParkingActionResult> {
  let item: ParkingLotItem;
  try { item = await operation(); }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? "Check this thought." };
    if (error instanceof ParkingError || error instanceof FocusCaptureError) return { ok: false, message: error.message };
    console.error("Parking Lot mutation failed. No input or connection details logged.");
    return { ok: false, uncertain: true, message: "This save was not confirmed. Your entry is kept. Retry to confirm the same save." };
  }
  revalidatePath("/parking-lot");
  revalidatePath("/reviews");
  return { ok: true, id: item.id, message };
}
export async function createParkingAction(input: unknown) { return mutate(() => service.create(input), "Thought parked."); }
export async function updateParkingAction(input: unknown) { return mutate(() => service.update(input), "Thought updated."); }
export async function reviewParkingAction(input: unknown) { return mutate(() => service.review(input), "Review status saved."); }
export async function archiveParkingAction(input: unknown) { return mutate(() => service.archive(input), "Archive status saved."); }
export async function deleteParkingAction(input: unknown) { return mutate(() => service.delete(input), "Thought deleted."); }
