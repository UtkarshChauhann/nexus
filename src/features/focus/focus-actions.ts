"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createFocusService, FocusError } from "./focus-service";
import type { FocusActionResult, FocusView } from "./focus-schemas";

const service = createFocusService(prisma);

async function mutate(operation: () => Promise<FocusView | { session: FocusView; conflict: boolean }>, revalidate = true): Promise<FocusActionResult> {
  let result: FocusView | { session: FocusView; conflict: boolean };
  try { result = await operation(); }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? "Check the focus settings." };
    if (error instanceof FocusError) return { ok: false, message: error.message };
    if (/busy|locked|P2034|P2028|timed out/i.test(String(error))) return { ok: false, message: "The database is busy. Recording is unconfirmed; reload Focus to recover safely." };
    console.error("Focus persistence failed. No input or connection details logged.");
    return { ok: false, message: "Could not confirm focus persistence. Recording is stopped in this view. Reload Focus to recover acknowledged time." };
  }
  if (revalidate) { revalidatePath("/today"); revalidatePath("/week"); }
  const session = "session" in result ? result.session : result;
  const conflict = "conflict" in result && result.conflict;
  return { ok: true, session, conflict, message: conflict ? `An open session already belongs to “${session.missionTitle}”. Open that session before starting another.` : "Focus state saved." };
}

export async function startFocusAction(input: unknown) { return mutate(() => service.start(input)); }
export async function recoverFocusAction(input: unknown) { return mutate(() => service.recover(input), false); }
export async function checkpointFocusAction(input: unknown) { return mutate(() => service.checkpoint(input), false); }
export async function pauseFocusAction(input: unknown) { return mutate(() => service.pause(input)); }
export async function resumeFocusAction(input: unknown) { return mutate(() => service.resume(input)); }
export async function nextFocusAction(input: unknown) { return mutate(() => service.next(input)); }
export async function endFocusAction(input: unknown) { return mutate(() => service.end(input)); }
