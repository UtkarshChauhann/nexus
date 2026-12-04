import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { createMissionService } from "@/features/missions/mission-service";
import { getMissionProgress } from "@/features/missions/mission-schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// No DATABASE_URL from the user's environment is ever used by this client.
const testDirectory = mkdtempSync(join(tmpdir(), "nexus-missions-"));
const databasePath = join(testDirectory, "test.db");
const databaseUrl = `file:${databasePath.replaceAll("\\", "/")}`;
const root = fileURLToPath(new URL("../", import.meta.url));
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: databaseUrl }) });
const service = createMissionService(db);
const day = "2026-10-26";
const tomorrow = "2026-10-27";
const input = (changes: Record<string, unknown> = {}) => ({ title: "Revise arrays", category: "DSA", priority: "MUST_DO", dateKey: day, estimatedMinutes: 20, ...changes });

beforeAll(async () => {
  // Replays ALL tracked migrations into a uniquely-created disposable database.
  writeFileSync(databasePath, "");
  execFileSync(process.execPath, [join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: "pipe",
  });
  await db.appSettings.upsert({ where: { id: 1 }, create: { id: 1, studyTimezone: "Asia/Kolkata" }, update: {} });
  vi.doMock("@/lib/prisma", () => ({ prisma: db }));
});
beforeEach(async () => {
  // Only this fixture's disposable database is ever cleared.
  await db.mission.updateMany({ data: { activeXpTransactionId: null } });
  await db.xpTransaction.deleteMany();
  await db.mission.deleteMany();
  vi.clearAllMocks();
});
afterAll(async () => {
  await db.$disconnect();
  // Guard the resolved absolute target before recursively removing only this test's directory.
  const target = resolve(testDirectory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("nexus-missions-")) throw new Error("Unsafe test cleanup target.");
  rmSync(target, { recursive: true, force: true });
});

describe("database-backed daily mission service", () => {
  it("accepts the first and third Must-Do; preserves defaults and real timestamps", async () => {
    const first = await service.create(input());
    expect(first).toMatchObject({ status: "PENDING", actualMinutes: null, completedAt: null, deletedAt: null });
    expect(first.createdAt).toBeInstanceOf(Date);
    await service.create(input());
    await service.create(input());
    expect(await service.listDay(day)).toHaveLength(3);
    expect(await db.appSettings.findUnique({ where: { id: 1 } })).toMatchObject({ studyTimezone: "Asia/Kolkata" });
  });
  it("rejects a fourth Must-Do, including when existing missions are completed", async () => {
    for (let index = 0; index < 3; index++) await service.complete({ id: (await service.create(input())).id });
    await expect(service.create(input())).rejects.toThrow("already has 3 Must-Do");
    expect(await db.mission.count()).toBe(3);
  });
  it("accepts a second Optional and rejects a third", async () => {
    await service.create(input({ priority: "OPTIONAL" }));
    await service.create(input({ priority: "OPTIONAL" }));
    await expect(service.create(input({ priority: "OPTIONAL" }))).rejects.toThrow("already has 2 Optional");
  });
  it("allows edits on the same full day without counting the mission twice", async () => {
    const first = await service.create(input());
    await service.create(input()); await service.create(input());
    const updated = await service.update({ ...input({ title: "  Edited title  ", notes: "  Real notes  " }), id: first.id });
    expect(updated).toMatchObject({ title: "Edited title", notes: "Real notes", dateKey: day, actualMinutes: null });
  });
  it("checks new priority limits and rolls back rejected changes", async () => {
    const first = await service.create(input());
    const optional1 = await service.create(input({ priority: "OPTIONAL" }));
    await service.create(input({ priority: "OPTIONAL" }));
    await expect(service.update({ ...input({ title: "Should not persist", priority: "OPTIONAL" }), id: first.id })).rejects.toThrow("already has 2 Optional");
    expect(await db.mission.findUnique({ where: { id: first.id } })).toMatchObject({ priority: "MUST_DO", title: "Revise arrays" });
    await service.delete({ id: optional1.id });
    expect(await service.update({ ...input({ priority: "OPTIONAL" }), id: first.id })).toMatchObject({ priority: "OPTIONAL" });
  });
  it("rejects moving into a full destination date", async () => {
    const first = await service.create(input());
    for (let index = 0; index < 3; index++) await service.create(input({ dateKey: tomorrow }));
    await expect(service.reschedule({ id: first.id, dateKey: tomorrow })).rejects.toThrow("already has 3 Must-Do");
    await expect(service.update({ ...input({ dateKey: tomorrow }), id: first.id })).rejects.toThrow("already has 3 Must-Do");
    expect(await service.listDay(day)).toHaveLength(1);
  });
  it("reschedules deliberately and updates both day reads; historical missions stay put", async () => {
    const first = await service.create(input());
    expect(await service.listDay(tomorrow)).toHaveLength(0);
    await service.reschedule({ id: first.id, dateKey: tomorrow });
    expect(await service.listDay(day)).toHaveLength(0);
    expect(await service.listDay(tomorrow)).toHaveLength(1);
    expect(await service.listRange(day, tomorrow)).toHaveLength(1);
    await service.reschedule({ id: first.id, dateKey: tomorrow });
    expect(await service.listDay(tomorrow)).toHaveLength(1);
  });
  it("completes idempotently, reopens, and never invents actual minutes", async () => {
    const first = await service.create(input());
    const completed = await service.complete({ id: first.id });
    const duplicate = await service.complete({ id: first.id });
    expect(completed.completedAt).toBeInstanceOf(Date);
    expect(duplicate.completedAt).toEqual(completed.completedAt);
    expect(duplicate.updatedAt).toEqual(completed.updatedAt);
    const reopened = await service.reopen({ id: first.id });
    expect(reopened).toMatchObject({ status: "PENDING", completedAt: null, actualMinutes: null });
    expect((await service.reopen({ id: first.id })).updatedAt).toEqual(reopened.updatedAt);
  });
  it("keeps concurrent complete actions idempotent", async () => {
    const first = await service.create(input());
    const results = await Promise.all(Array.from({ length: 4 }, () => service.complete({ id: first.id })));
    expect(new Set(results.map(result => result.completedAt?.toISOString())).size).toBe(1);
  });
  it("soft-deletes, frees capacity, and excludes deleted records from progress/views", async () => {
    const first = await service.create(input());
    await service.create(input()); await service.create(input());
    await service.complete({ id: first.id });
    const deleted = await service.delete({ id: first.id });
    expect(deleted.deletedAt).toBeInstanceOf(Date);
    expect((await service.delete({ id: first.id })).deletedAt).toEqual(deleted.deletedAt);
    await service.create(input());
    expect(await service.listDay(day)).toHaveLength(3);
    expect(await db.mission.count()).toBe(4);
    expect(getMissionProgress(await db.mission.findMany()).overallCompleted).toBe(0);
    await expect(service.reopen({ id: first.id })).rejects.toThrow("no longer available");
  });
  it("cannot exceed either daily limit under near-simultaneous requests", async () => {
    const requests = [
      ...Array.from({ length: 7 }, () => service.create(input())),
      ...Array.from({ length: 5 }, () => service.create(input({ priority: "OPTIONAL" }))),
    ];
    const results = await Promise.allSettled(requests);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(5);
    expect(getMissionProgress(await service.listDay(day))).toMatchObject({ mustDoTotal: 3, optionalTotal: 2 });
    for (const result of results) if (result.status === "rejected") expect(result.reason).toMatchObject({ code: "LIMIT" });
  });
  it("holds capacity under independent concurrent Node processes", async () => {
    const script = `
      import { PrismaClient } from './src/generated/prisma/client.ts';
      import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
      import { createMissionService } from './src/features/missions/mission-service.ts';
      const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.TEST_DATABASE_URL }) });
      const service = createMissionService(db);
      try {
        for (let index = 0; index < 4; index++) {
          try { await service.create({ title: 'Concurrent test', category: 'DSA', priority: 'MUST_DO', dateKey: '2026-10-26', estimatedMinutes: 20 }); }
          catch (error) { if (error.code !== 'LIMIT') throw error; }
        }
      } finally { await db.$disconnect(); }
    `;
    const execute = promisify(execFile);
    await Promise.all(Array.from({ length: 2 }, () => execute(process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", script],
      { cwd: root, env: { ...process.env, TEST_DATABASE_URL: databaseUrl }, timeout: 15_000 },
    )));
    expect(await service.listDay(day)).toHaveLength(3);
  });
  it("persists edits, completion, reopen and deletion across fresh Prisma connections", async () => {
    const first = await service.create(input());
    await service.update({ ...input({ title: "Persisted edit" }), id: first.id });
    await service.complete({ id: first.id });
    const reader = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: databaseUrl }) });
    try {
      const separateService = createMissionService(reader);
      expect((await separateService.listDay(day))[0]).toMatchObject({ title: "Persisted edit", status: "COMPLETED" });
      await service.reopen({ id: first.id });
      expect((await separateService.listDay(day))[0]).toMatchObject({ status: "PENDING", completedAt: null });
      await service.delete({ id: first.id });
      expect(await separateService.listDay(day)).toHaveLength(0);
    } finally { await reader.$disconnect(); }
  });
  it("returns actionable Server Action validation errors and revalidates both routes on success", async () => {
    const actions = await import("@/features/missions/mission-actions");
    const { revalidatePath } = await import("next/cache");
    expect(await actions.createMissionAction(input({ title: " " }))).toMatchObject({ ok: false, fieldErrors: { title: ["Give your mission a title."] } });
    expect(revalidatePath).not.toHaveBeenCalled();
    const created = await actions.createMissionAction(input());
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error("Expected creation success.");
    expect(await actions.updateMissionAction({ ...input({ title: "Edited via action" }), id: created.id })).toMatchObject({ ok: true });
    expect(await actions.completeMissionAction({ id: created.id })).toMatchObject({ ok: true });
    expect(await actions.reopenMissionAction({ id: created.id })).toMatchObject({ ok: true });
    expect(await actions.rescheduleMissionAction({ id: created.id, dateKey: tomorrow })).toMatchObject({ ok: true, dateKey: tomorrow });
    expect(revalidatePath).toHaveBeenCalledWith("/today");
    expect(revalidatePath).toHaveBeenCalledWith("/week");
    expect(await actions.deleteMissionAction({ id: created.id })).toMatchObject({ ok: true });
    expect(await actions.createMissionAction({ ...input(), status: "COMPLETED" })).toMatchObject({ ok: false });
  });
});
