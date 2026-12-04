import "server-only";
import type { FocusSession, Prisma } from "@/generated/prisma/client";
import { focusPlanSchema } from "./focus-policy";
import type { FocusCaptureContext } from "./focus-schemas";

export class FocusCaptureError extends Error {}

export async function captureOwner(tx: Prisma.TransactionClient, context: FocusCaptureContext) {
  const session = await tx.focusSession.findUnique({ where: { id: context.id } });
  if (!session) throw new FocusCaptureError("This focus session no longer exists. Return to Focus.");
  if (session.ownerId !== context.ownerId) throw new FocusCaptureError("This session is controlled by another tab. Cancel and recover Focus before capturing again.");
  return session;
}

/** Capture never alters accounting: the existing focus service must pause first. */
export function requirePausedWork(session: FocusSession, context: FocusCaptureContext) {
  if (session.status !== "PAUSED") throw new FocusCaptureError("Pause an open work interval before capturing. This session may have advanced or ended.");
  if (focusPlanSchema.parse(session.configurationSnapshot)[session.currentIntervalIndex].kind !== "WORK") throw new FocusCaptureError("Capture is available during work intervals, not breaks.");
  if (session.revision !== context.revision) throw new FocusCaptureError("The session changed. Cancel and reopen capture from the paused timer.");
}
