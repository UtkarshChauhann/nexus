import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMissionService } from "@/features/missions/mission-service";
import { createProgressionService } from "@/features/progression/xp-service";
import { DEFAULT_REWARDS } from "@/features/progression/xp-policy";
import { createTargetService } from "@/features/targets/target-service";
import { getStageProgress } from "@/features/targets/target-schemas";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const fixture = temporaryDatabase();
const { db } = fixture;
const missions = createMissionService(db);
const progression = createProgressionService(db);
const targets = createTargetService(db);
const day = "2026-10-26";
const missionInput = (overrides: Record<string, unknown> = {}) => ({ title: "Real test mission", category: "DSA", priority: "MUST_DO", dateKey: day, estimatedMinutes: 20, ...overrides });
const targetInput = (overrides: Record<string, unknown> = {}) => ({ company: "Example employer", role: "Software engineer", priority: "HIGH", status: "PREPARING", isActive: false, ...overrides });
beforeAll(() => { fixture.migrate(); vi.doMock("@/lib/prisma", () => ({ prisma: db })); });
beforeEach(() => { vi.clearAllMocks(); return fixture.reset(); });
afterAll(() => fixture.close());

describe("atomic, auditable XP", () => {
  it("stores the documented reward defaults", async () => expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).missionRewards).toEqual(DEFAULT_REWARDS));
  it.each(Object.entries(DEFAULT_REWARDS))("awards the captured %s reward on completion only", async (category, xp) => {
    const mission = await missions.create(missionInput({ category }));
    expect((await progression.summary(day)).totalXP).toBe(0);
    await missions.complete({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(xp);
    expect(await db.xpTransaction.findFirst()).toMatchObject({ amount: xp, category, sourceId: mission.id, dateKey: day, kind: "AWARD" });
  });
  it("does not duplicate concurrent completion awards or timestamps", async () => {
    const mission = await missions.create(missionInput());
    const completed = await Promise.all(Array.from({ length: 8 }, () => missions.complete({ id: mission.id })));
    expect(new Set(completed.map(row => row.completedAt?.toISOString())).size).toBe(1);
    expect(await db.xpTransaction.count()).toBe(1);
    expect((await progression.summary(day)).totalXP).toBe(100);
  });
  it("reverses once, keeps both audit entries, and re-completes at current rewards", async () => {
    const mission = await missions.create(missionInput());
    await missions.complete({ id: mission.id });
    await progression.updateRewards({ ...DEFAULT_REWARDS, DSA: 175 });
    expect((await progression.summary(day)).totalXP).toBe(100);
    await missions.reopen({ id: mission.id }); await missions.reopen({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(0);
    const reversal = await db.xpTransaction.findFirstOrThrow({ where: { kind: "REVERSAL" } });
    expect(reversal).toMatchObject({ amount: -100, sourceId: mission.id });
    expect(reversal.reversalOfId).not.toBeNull();
    await missions.complete({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(175);
    expect(await db.xpTransaction.count()).toBe(3);
    expect((await db.mission.findUniqueOrThrow({ where: { id: mission.id } })).rewardSequence).toBe(2);
  });
  it("reverses completed deletion once and never penalizes pending deletion", async () => {
    const mission = await missions.create(missionInput());
    await missions.complete({ id: mission.id });
    await missions.delete({ id: mission.id }); await missions.delete({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(0);
    expect(await db.xpTransaction.count()).toBe(2);
    const pending = await missions.create(missionInput());
    await missions.delete({ id: pending.id });
    expect(await db.xpTransaction.count()).toBe(2);
  });
  it("retains captured rewards on completed category edits until recompletion", async () => {
    const mission = await missions.create(missionInput());
    await missions.complete({ id: mission.id });
    await missions.update({ ...missionInput({ category: "OTHER" }), id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(100);
    expect(await db.xpTransaction.count()).toBe(1);
    await missions.reopen({ id: mission.id }); await missions.complete({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(25);
  });
  it("transfers captured XP between study dates without changing its amount or completedAt", async () => {
    const mission = await missions.create(missionInput());
    const completed = await missions.complete({ id: mission.id });
    await progression.updateRewards({ ...DEFAULT_REWARDS, DSA: 200 });
    await missions.reschedule({ id: mission.id, dateKey: "2026-10-27" });
    let summary = await progression.summary(day);
    expect(summary).toMatchObject({ totalXP: 100, todayXP: 0, streak: { current: 0, longest: 0 } });
    expect(summary.days).toContainEqual({ dateKey: "2026-10-27", xp: 100 });
    expect((await db.mission.findUniqueOrThrow({ where: { id: mission.id } })).completedAt).toEqual(completed.completedAt);
    await missions.update({ ...missionInput({ dateKey: day, category: "OTHER" }), id: mission.id });
    summary = await progression.summary(day);
    expect(summary).toMatchObject({ totalXP: 100, todayXP: 100, streak: { current: 1, longest: 1 } });
    expect(await db.xpTransaction.count()).toBe(5);
  });
  it("does not move XP or mutate a mission when the destination is full", async () => {
    const mission = await missions.create(missionInput());
    await missions.complete({ id: mission.id });
    for (let index = 0; index < 3; index++) await missions.create(missionInput({ dateKey: "2026-10-27" }));
    await expect(missions.reschedule({ id: mission.id, dateKey: "2026-10-27" })).rejects.toThrow("already has 3");
    expect((await progression.summary(day)).todayXP).toBe(100);
    expect(await db.xpTransaction.count()).toBe(1);
  });
  it("rolls back mission state and every ledger write if completion fails, then retries cleanly", async () => {
    const mission = await missions.create(missionInput());
    await db.$executeRawUnsafe(`CREATE TRIGGER fail_completion BEFORE UPDATE OF status ON Mission WHEN NEW.status = 'COMPLETED' BEGIN SELECT RAISE(ABORT, 'injected failure'); END`);
    try { await expect(missions.complete({ id: mission.id })).rejects.toThrow(); }
    finally { await db.$executeRawUnsafe("DROP TRIGGER fail_completion"); }
    expect(await db.mission.findUnique({ where: { id: mission.id } })).toMatchObject({ status: "PENDING", completedAt: null, activeXpTransactionId: null, rewardSequence: 0 });
    expect(await db.xpTransaction.count()).toBe(0);
    await missions.complete({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(100);
    expect(await db.xpTransaction.count()).toBe(1);
  });
  it("rolls back a failed reversal and permits a clean retry", async () => {
    const mission = await missions.create(missionInput());
    await missions.complete({ id: mission.id });
    await db.$executeRawUnsafe(`CREATE TRIGGER fail_reopen BEFORE UPDATE OF status ON Mission WHEN NEW.status = 'PENDING' BEGIN SELECT RAISE(ABORT, 'injected failure'); END`);
    try { await expect(missions.reopen({ id: mission.id })).rejects.toThrow(); }
    finally { await db.$executeRawUnsafe("DROP TRIGGER fail_reopen"); }
    expect((await progression.summary(day)).totalXP).toBe(100);
    expect(await db.xpTransaction.count()).toBe(1);
    await missions.reopen({ id: mission.id });
    expect((await progression.summary(day)).totalXP).toBe(0);
  });
  it("recomputes streaks after a correction and ignores future rewards", async () => {
    const yesterday = await missions.create(missionInput({ dateKey: "2026-10-25" }));
    const future = await missions.create(missionInput({ dateKey: "2026-10-27" }));
    await missions.complete({ id: yesterday.id }); await missions.complete({ id: future.id });
    expect((await progression.summary(day)).streak).toEqual({ current: 1, longest: 1 });
    await missions.reopen({ id: yesterday.id });
    expect((await progression.summary(day)).streak).toEqual({ current: 0, longest: 0 });
  });
  it("rejects invalid reward settings without changing persisted configuration", async () => {
    await expect(progression.updateRewards({ ...DEFAULT_REWARDS, DSA: -100 })).rejects.toThrow();
    expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).missionRewards).toEqual(DEFAULT_REWARDS);
  });
  it("keeps rewards idempotent across independent concurrent Node processes", async () => {
    const mission = await missions.create(missionInput());
    const script = `
      import { PrismaClient } from './src/generated/prisma/client.ts';
      import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
      import { createMissionService } from './src/features/missions/mission-service.ts';
      const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.TEST_DATABASE_URL }) });
      try { for (let index = 0; index < 3; index++) await createMissionService(db).complete({ id: process.env.TEST_MISSION_ID }); }
      finally { await db.$disconnect(); }
    `;
    await Promise.all(Array.from({ length: 2 }, () => promisify(execFile)(process.execPath, ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", script], { cwd: fixture.root, env: { ...process.env, TEST_DATABASE_URL: fixture.url, TEST_MISSION_ID: mission.id }, timeout: 15_000 })));
    expect(await db.xpTransaction.count()).toBe(1);
    expect((await progression.summary(day)).totalXP).toBe(100);
  });
});

describe("placement targets and ordered stages", () => {
  it("switches active targets and keeps only one active under concurrent changes", async () => {
    const first = await targets.create(targetInput({ isActive: true }));
    const second = await targets.create(targetInput({ company: "Second employer", isActive: true }));
    expect((await targets.active())?.id).toBe(second.id);
    await Promise.all(Array.from({ length: 6 }, (_, index) => targets.activate({ id: index % 2 ? first.id : second.id })));
    expect(await db.placementTarget.count({ where: { isActive: true, deletedAt: null } })).toBe(1);
    await expect(db.placementTarget.create({ data: { company: "Invalid concurrent active", role: "Test", isActive: true } })).rejects.toThrow();
  });
  it("edits fields and notes, then archives without deleting stages or activating another target", async () => {
    const target = await targets.create(targetInput({ isActive: true }));
    await targets.addStage({ placementTargetId: target.id, name: "Assessment", status: "PENDING" });
    await targets.update({ ...targetInput({ company: "Edited employer", notes: "  Real notes  ", expectedDate: "2027-01-01", isActive: true }), id: target.id });
    expect((await targets.active())).toMatchObject({ company: "Edited employer", notes: "Real notes", expectedDate: "2027-01-01" });
    await targets.archive({ id: target.id }); await targets.archive({ id: target.id });
    expect(await targets.list()).toHaveLength(0);
    expect(await targets.active()).toBeNull();
    expect(await db.placementStage.count()).toBe(1);
    await expect(targets.addStage({ placementTargetId: target.id, name: "Invalid", status: "PENDING" })).rejects.toThrow("no longer available");
  });
  it("creates stages in order, updates status idempotently, and persists notes", async () => {
    const target = await targets.create(targetInput());
    const stage = await targets.addStage({ placementTargetId: target.id, name: "Coding", status: "PENDING", notes: "Preparation notes" });
    expect(stage.position).toBe(1);
    const completed = await targets.setStageStatus({ id: stage.id, placementTargetId: target.id, status: "COMPLETED" });
    expect((await targets.setStageStatus({ id: stage.id, placementTargetId: target.id, status: "COMPLETED" })).completedAt).toEqual(completed.completedAt);
    expect(await targets.updateStage({ id: stage.id, placementTargetId: target.id, name: "Coding interview", status: "COMPLETED", notes: "Updated notes" })).toMatchObject({ completedAt: completed.completedAt, notes: "Updated notes" });
    expect(await targets.setStageStatus({ id: stage.id, placementTargetId: target.id, status: "IN_PROGRESS" })).toMatchObject({ completedAt: null });
    expect(await db.xpTransaction.count()).toBe(0);
  });
  it("reorders with contiguous unique positions and rejects cross-target ownership", async () => {
    const first = await targets.create(targetInput()); const second = await targets.create(targetInput());
    const a = await targets.addStage({ placementTargetId: first.id, name: "A", status: "PENDING" });
    const b = await targets.addStage({ placementTargetId: first.id, name: "B", status: "PENDING" });
    await targets.reorderStage({ id: b.id, placementTargetId: first.id, direction: "UP" });
    expect((await targets.list()).find(target => target.id === first.id)?.stages.map(stage => stage.name)).toEqual(["B", "A"]);
    await targets.reorderStage({ id: b.id, placementTargetId: first.id, direction: "UP" });
    await targets.reorderStage({ id: a.id, placementTargetId: first.id, direction: "DOWN" });
    expect((await db.placementStage.findMany({ where: { placementTargetId: first.id }, orderBy: { position: "asc" } })).map(stage => stage.position)).toEqual([1, 2]);
    await expect(targets.reorderStage({ id: a.id, placementTargetId: second.id, direction: "UP" })).rejects.toThrow("does not belong");
    await expect(targets.setStageStatus({ id: a.id, placementTargetId: second.id, status: "COMPLETED" })).rejects.toThrow("does not belong");
    await expect(targets.updateStage({ id: a.id, placementTargetId: second.id, name: "Invalid", status: "PENDING" })).rejects.toThrow("does not belong");
    await expect(targets.addStage({ placementTargetId: first.id, name: "Invalid position", status: "PENDING", position: 99 })).rejects.toThrow();
  });
  it("initializes the IBM starter once, never duplicates after edits or archive, and creates no missions", async () => {
    const results = await Promise.all(Array.from({ length: 3 }, () => targets.initializeStarter({})));
    expect(results.filter(result => result.created)).toHaveLength(1);
    const record = await targets.active();
    expect(record).toMatchObject({ company: "IBM", role: "Associate System Engineer", expectedDate: null, priority: "HIGH" });
    expect(record?.stages).toHaveLength(5);
    expect(record?.stages.map(stage => stage.status)).toEqual(["COMPLETED", "PENDING", "PENDING", "PENDING", "PENDING"]);
    expect(await db.mission.count()).toBe(0); expect(await db.xpTransaction.count()).toBe(0);
    if (!record) throw new Error("Expected starter.");
    await targets.update({ ...targetInput({ company: "Edited IBM", isActive: true }), id: record.id });
    await targets.archive({ id: record.id });
    expect((await targets.initializeStarter({})).created).toBe(false);
    expect(await db.placementTarget.count()).toBe(1);
  });
  it("does not replace another active target when adding the starter", async () => {
    const target = await targets.create(targetInput({ isActive: true }));
    await targets.initializeStarter({});
    expect((await targets.active())?.id).toBe(target.id);
  });
  it("computes stage progress without treating skipped or empty assessments as completed", () => {
    expect(getStageProgress([{ status: "COMPLETED" }, { status: "PENDING" }, { status: "SKIPPED" }])).toEqual({ completed: 1, total: 2, skipped: 1, percentage: 50 });
    expect(getStageProgress([]).percentage).toBe(0);
  });
  it("validates targets, dates and stages and revalidates both target and Today routes", async () => {
    const actions = await import("@/features/targets/target-actions");
    const { revalidatePath } = await import("next/cache");
    expect(await actions.createTargetAction(targetInput({ expectedDate: "2026-02-30" }))).toMatchObject({ ok: false });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await actions.createTargetAction(targetInput())).toMatchObject({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/targets"); expect(revalidatePath).toHaveBeenCalledWith("/today");
    await expect(targets.create(targetInput({ company: " " }))).rejects.toThrow();
    await expect(targets.create({ ...targetInput(), templateKey: "forged" })).rejects.toThrow();
  });
});
