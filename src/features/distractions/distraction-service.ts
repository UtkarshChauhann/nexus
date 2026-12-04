import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { getStudyDay } from "@/lib/dates";
import { captureOwner, FocusCaptureError, requirePausedWork } from "@/features/focus/capture-context";
import { focusIdSchema } from "@/features/focus/focus-schemas";
import { createDistractionSchema, DISTRACTION_TYPES } from "./distraction-schemas";

export async function sessionDistractionSummary(tx: Prisma.TransactionClient, focusSessionId: string) {
  const groups = await tx.distraction.groupBy({ by: ["type"], where: { focusSessionId }, _count: { _all: true } });
  const order = Object.keys(DISTRACTION_TYPES);
  groups.sort((a, b) => b._count._all - a._count._all || order.indexOf(a.type) - order.indexOf(b.type));
  return { total: groups.reduce((sum, group) => sum + group._count._all, 0), mostCommon: groups[0] ? DISTRACTION_TYPES[groups[0].type] : null };
}

export function createDistractionService(db: PrismaClient, clock: () => Date = () => new Date()) {
  return {
    async create(input: unknown) {
      const data = createDistractionSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const session = await captureOwner(tx, data.focus);
        const existing = await tx.distraction.findUnique({ where: { requestId: data.requestId } });
        if (existing) {
          if (existing.focusSessionId !== session.id || existing.type !== data.type || existing.note !== data.note) throw new FocusCaptureError("That capture request was already used. Cancel and start a new capture.");
          return existing; // A confirmed save can be retried even after termination; never insert again.
        }
        requirePausedWork(session, data.focus);
        const now = clock();
        return tx.distraction.create({ data: { focusSessionId: session.id, requestId: data.requestId, type: data.type, note: data.note, occurredAt: now, dateKey: getStudyDay(now).key } });
      });
    },
    summary(input: unknown) { return sessionDistractionSummary(db, focusIdSchema.parse(input).id); },
  };
}
