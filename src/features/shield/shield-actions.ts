"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createShieldService, sameOriginAppRequest, ShieldError } from "./shield-service";
import { ShieldValidationError } from "./shield-policy";

const service = createShieldService(prisma);
async function run<T>(operation: (origin: string) => Promise<T>) {
  try { return { ok: true as const, value: await operation(sameOriginAppRequest(await headers())) }; }
  catch (error) {
    if (error instanceof z.ZodError) return { ok: false as const, message: error.issues[0]?.message ?? "Check Focus Shield settings." };
    if (error instanceof ShieldError || error instanceof ShieldValidationError) return { ok: false as const, message: error.message };
    console.error("Focus Shield request failed. No credentials or connection details logged.");
    return { ok: false as const, message: "Could not confirm Focus Shield settings. Your timer is unaffected. Retry or reload to check the saved state." };
  }
}
export async function getShieldStatusAction() { return run(() => service.status()); }
export async function saveShieldAction(input: unknown) {
  const result = await run(() => service.save(input));
  if (result.ok) revalidatePath("/focus");
  return result;
}
export async function pairShieldAction(input: unknown) { return run(origin => service.pair(input, origin)); }
export async function revokeShieldAction() { return run(() => service.revoke()); }
