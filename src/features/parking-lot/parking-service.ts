import "server-only";
import type { ParkingLotItem, Prisma, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { captureOwner, requirePausedWork } from "@/features/focus/capture-context";
import { archiveParkingSchema, createParkingSchema, parkingFilterSchema, parkingIdSchema, reviewParkingSchema, updateParkingSchema, type ParkingItem } from "./parking-schemas";

export class ParkingError extends Error {}

export function createParkingService(db: PrismaClient, clock: () => Date = () => new Date()) {
  async function active(tx: Prisma.TransactionClient, id: string) {
    const item = await tx.parkingLotItem.findUnique({ where: { id } });
    if (!item || item.deletedAt) throw new ParkingError("This thought is no longer available. Refresh the Parking Lot.");
    return item;
  }
  return {
    async create(input: unknown) {
      const data = createParkingSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const session = data.focus ? await captureOwner(tx, data.focus) : null;
        const existing = await tx.parkingLotItem.findUnique({ where: { requestId: data.requestId } });
        if (existing) {
          if (existing.sourceFocusSessionId !== (session?.id ?? null) || existing.title !== data.title || existing.category !== data.category) throw new ParkingError("That capture request was already used. Reopen the form for a new thought.");
          return existing;
        }
        if (session && data.focus) requirePausedWork(session, data.focus);
        return tx.parkingLotItem.create({ data: { title: data.title, category: data.category, requestId: data.requestId, sourceFocusSessionId: session?.id, createdAt: clock() } });
      });
    },
    async update(input: unknown) {
      const { id, ...data } = updateParkingSchema.parse(input);
      return withWriteTransaction(db, async tx => { await active(tx, id); return tx.parkingLotItem.update({ where: { id }, data }); });
    },
    async review(input: unknown) {
      const { id, reviewed } = reviewParkingSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const item = await active(tx, id);
        return tx.parkingLotItem.update({ where: { id }, data: { reviewedAt: reviewed ? item.reviewedAt ?? clock() : null } });
      });
    },
    async archive(input: unknown) {
      const { id, archived } = archiveParkingSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const item = await active(tx, id);
        return tx.parkingLotItem.update({ where: { id }, data: { archivedAt: archived ? item.archivedAt ?? clock() : null } });
      });
    },
    async delete(input: unknown) {
      const { id } = parkingIdSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const item = await tx.parkingLotItem.findUnique({ where: { id } });
        if (!item) throw new ParkingError("This thought is no longer available.");
        return item.deletedAt ? item : tx.parkingLotItem.update({ where: { id }, data: { deletedAt: clock() } });
      });
    },
    list(input: unknown) {
      const status = parkingFilterSchema.parse(input);
      const where: Prisma.ParkingLotItemWhereInput = { deletedAt: null };
      if (status === "ARCHIVED") where.archivedAt = { not: null };
      else if (status !== "ALL") { where.archivedAt = null; where.reviewedAt = status === "REVIEWED" ? { not: null } : null; }
      return db.parkingLotItem.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    },
  };
}

export function toParkingItem(item: ParkingLotItem): ParkingItem {
  return { id: item.id, title: item.title, category: item.category, createdAt: item.createdAt.toISOString(), reviewedAt: item.reviewedAt?.toISOString() ?? null, archivedAt: item.archivedAt?.toISOString() ?? null, sourceFocusSessionId: item.sourceFocusSessionId };
}

