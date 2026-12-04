import "server-only";
import type { PlacementStage, PlacementTarget, Prisma, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { createStageSchema, createTargetSchema, reorderStageSchema, stageStatusSchema, starterTemplateSchema, targetIdSchema, updateStageSchema, updateTargetSchema, type TargetItem } from "./target-schemas";
import { IBM_STARTER } from "./starter-template";

export class TargetError extends Error {}
const stagesOrder = { stages: { orderBy: { position: "asc" as const } } };

export function createTargetService(db: PrismaClient) {
  async function target(tx: Prisma.TransactionClient, id: string) {
    const record = await tx.placementTarget.findUnique({ where: { id } });
    if (!record || record.deletedAt) throw new TargetError("This placement target is no longer available. Refresh the page.");
    return record;
  }
  async function stage(tx: Prisma.TransactionClient, id: string, placementTargetId: string) {
    await target(tx, placementTargetId);
    const record = await tx.placementStage.findFirst({ where: { id, placementTargetId } });
    if (!record) throw new TargetError("That stage does not belong to this target. Refresh and try again.");
    return record;
  }
  const deactivate = (tx: Prisma.TransactionClient) => tx.placementTarget.updateMany({ where: { isActive: true }, data: { isActive: false } });
  const completionTime = (status: string, previous?: PlacementStage) => status === "COMPLETED" ? previous?.completedAt ?? new Date() : null;

  return {
    list() {
      return db.placementTarget.findMany({ where: { deletedAt: null }, include: stagesOrder, orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
    },
    active() {
      return db.placementTarget.findFirst({ where: { isActive: true, deletedAt: null }, include: stagesOrder });
    },
    async create(input: unknown) {
      const data = createTargetSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        if (data.isActive) await deactivate(tx);
        return tx.placementTarget.create({ data });
      });
    },
    async update(input: unknown) {
      const { id, ...data } = updateTargetSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        await target(tx, id);
        if (data.isActive) await deactivate(tx);
        return tx.placementTarget.update({ where: { id }, data });
      });
    },
    async activate(input: unknown) {
      const { id } = targetIdSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const record = await target(tx, id);
        if (record.isActive) return record;
        await deactivate(tx);
        return tx.placementTarget.update({ where: { id }, data: { isActive: true } });
      });
    },
    async archive(input: unknown) {
      const { id } = targetIdSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const record = await tx.placementTarget.findUnique({ where: { id } });
        if (!record) throw new TargetError("This target is no longer available.");
        if (record.deletedAt) return record;
        return tx.placementTarget.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
      });
    },
    async addStage(input: unknown) {
      const data = createStageSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        await target(tx, data.placementTargetId);
        const count = await tx.placementStage.count({ where: { placementTargetId: data.placementTargetId } });
        return tx.placementStage.create({ data: { ...data, position: count + 1, completedAt: completionTime(data.status) } });
      });
    },
    async updateStage(input: unknown) {
      const { id, ...data } = updateStageSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const previous = await stage(tx, id, data.placementTargetId);
        return tx.placementStage.update({ where: { id }, data: { ...data, completedAt: completionTime(data.status, previous) } });
      });
    },
    async setStageStatus(input: unknown) {
      const { id, placementTargetId, status } = stageStatusSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const previous = await stage(tx, id, placementTargetId);
        if (previous.status === status) return previous;
        return tx.placementStage.update({ where: { id }, data: { status, completedAt: completionTime(status, previous) } });
      });
    },
    async reorderStage(input: unknown) {
      const { id, placementTargetId, direction } = reorderStageSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const previous = await stage(tx, id, placementTargetId);
        const position = previous.position + (direction === "UP" ? -1 : 1);
        const neighbor = await tx.placementStage.findUnique({ where: { placementTargetId_position: { placementTargetId, position } } });
        if (!neighbor) return previous;
        // Zero is only a transaction-local swap slot; public inputs cannot assign positions.
        await tx.placementStage.update({ where: { id }, data: { position: 0 } });
        await tx.placementStage.update({ where: { id: neighbor.id }, data: { position: previous.position } });
        return tx.placementStage.update({ where: { id }, data: { position } });
      });
    },
    async initializeStarter(input: unknown) {
      starterTemplateSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const existing = await tx.placementTarget.findUnique({ where: { templateKey: IBM_STARTER.key } });
        if (existing) return { target: existing, created: false };
        const active = await tx.placementTarget.findFirst({ where: { isActive: true, deletedAt: null } });
        const record = await tx.placementTarget.create({ data: {
          company: IBM_STARTER.company, role: IBM_STARTER.role, priority: "HIGH",
          templateKey: IBM_STARTER.key, isActive: !active,
          stages: { create: IBM_STARTER.stages.map((item, index) => ({ ...item, position: index + 1, completedAt: completionTime(item.status) })) },
        } });
        return { target: record, created: true };
      });
    },
  };
}

export function toTargetItem(target: PlacementTarget & { stages: PlacementStage[] }): TargetItem {
  return {
    id: target.id, company: target.company, role: target.role, expectedDate: target.expectedDate,
    priority: target.priority, status: target.status, isActive: target.isActive, notes: target.notes,
    stages: target.stages.map(stage => ({ id: stage.id, placementTargetId: stage.placementTargetId, name: stage.name, position: stage.position, status: stage.status, notes: stage.notes, completedAt: stage.completedAt?.toISOString() ?? null })),
  };
}
