import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { temporaryDatabase } from "./database";
import { createSettingsService } from "@/features/settings/settings-service";
import { DEFAULT_REWARDS } from "@/features/progression/xp-policy";
import { DEFAULT_RECOVERY } from "@/features/recovery/recovery-schemas";
import { createMissionService } from "@/features/missions/mission-service";
import { createFocusService } from "@/features/focus/focus-service";
import { createRecoveryService } from "@/features/recovery/recovery-service";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const fixture = temporaryDatabase(), { db } = fixture;
const service = createSettingsService(db), missions = createMissionService(db);
const clock = () => new Date("2026-11-02T10:00:00Z");
const focus = createFocusService(db, clock), recovery = createRecoveryService(db, clock);
const mission = (title = "Study") => missions.create({ title, category: "DSA", dateKey: "2026-11-02", priority: "MUST_DO", estimatedMinutes: 20 });
beforeAll(() => { fixture.migrate(); vi.doMock("@/lib/prisma", () => ({ prisma: db })); });
beforeEach(() => fixture.reset());
afterAll(() => fixture.close());

it("reads existing defaults and persists independently across service instances without clobbering other settings", async () => {
  await db.appSettings.update({ where: { id: 1 }, data: { focusShield: { enabled: false, untouched: true } } });
  await Promise.all([
    service.update({ section: "focus", value: { workMinutes: 45, breakMinutes: 10 } }),
    service.update({ section: "rewards", value: { ...DEFAULT_REWARDS, DSA: 120 } }),
    service.update({ section: "recovery", value: DEFAULT_RECOVERY.map(item => ({ ...item, estimatedMinutes: 5 })) }),
  ]);
  const saved = await createSettingsService(db).get();
  expect(saved.focus).toEqual({ workMinutes: 45, breakMinutes: 10 });
  expect(saved.rewards.DSA).toBe(120); expect(saved.recovery.map(item => item.estimatedMinutes)).toEqual([5, 5, 5]);
  expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).focusShield).toEqual({ enabled: false, untouched: true });
});

it("rejects forged JSON, incomplete rewards, invalid durations and non-three recovery defaults without mutation", async () => {
  const before = await service.get();
  for (const input of [
    { section: "focus", value: { workMinutes: 91, breakMinutes: 5 } },
    { section: "focus", value: { workMinutes: 20, breakMinutes: 0 } },
    { section: "focus", value: { workMinutes: 20, breakMinutes: 5, extra: true } },
    { section: "rewards", value: { DSA: 5 } },
    { section: "rewards", value: { ...DEFAULT_REWARDS, DSA: -1 } },
    { section: "rewards", value: { ...DEFAULT_REWARDS, DSA: 1.5 } },
    { section: "rewards", value: { ...DEFAULT_REWARDS, OTHER: 10001 } },
    { section: "recovery", value: DEFAULT_RECOVERY.slice(1) },
    { section: "recovery", value: DEFAULT_RECOVERY.map(item => ({ ...item, title: " " })) },
    { section: "general", value: { studyTimezone: "UTC" } },
  ]) await expect(service.update(input)).rejects.toThrow();
  expect(await service.get()).toEqual(before);
});

it("changes future focus plans without modifying the open session or acknowledged ledger", async () => {
  const first = await mission(), second = await mission("Next mission");
  const started = await focus.start({ missionId: first.id });
  const original = await db.focusSession.findUniqueOrThrow({ where: { id: started.session.id } });
  await service.update({ section: "focus", value: { workMinutes: 10, breakMinutes: 3 } });
  expect(await db.focusSession.findUniqueOrThrow({ where: { id: original.id } })).toEqual(original);
  expect(await db.focusInterval.count()).toBe(0);
  // End through the existing lifecycle, then the next start reads the new default.
  const ownerId = "123e4567-e89b-42d3-a456-426614174000";
  const owned = await focus.recover({ id: original.id, ownerId });
  await focus.end({ id: original.id, ownerId, revision: owned.revision });
  const next = await focus.start({ missionId: second.id });
  expect(next.session.plan.map(interval => interval.seconds)).toEqual([600, 180, 600]);
});

it("preserves earned XP and exact reversal amounts while using changed rewards for new completions", async () => {
  const first = await mission(); await missions.complete({ id: first.id });
  const original = await db.xpTransaction.findMany();
  await service.update({ section: "rewards", value: { ...DEFAULT_REWARDS, DSA: 300 } });
  expect(await db.xpTransaction.findMany()).toEqual(original);
  const second = await mission("Next reward"); await missions.complete({ id: second.id });
  await missions.reopen({ id: first.id });
  const ledger = await db.xpTransaction.findMany();
  expect(ledger.find(item => item.kind === "REVERSAL")?.amount).toBe(-100);
  expect(ledger.find(item => item.sourceId === second.id)?.amount).toBe(300);
});

it("keeps activated recovery snapshots and missions intact; new previews use edited templates", async () => {
  const preview = await recovery.preview();
  const plan = await recovery.activate({ dateKey: preview.dateKey, expectedVersion: preview.expectedVersion, replaceIds: [], missions: preview.defaults });
  const originals = await db.mission.findMany();
  const edited = DEFAULT_RECOVERY.map(item => ({ ...item, title: `New ${item.title}`, estimatedMinutes: 8 }));
  await service.update({ section: "recovery", value: edited });
  expect(await db.recoveryPlan.findUniqueOrThrow({ where: { id: plan.id } })).toEqual(plan);
  expect(await db.mission.findMany()).toEqual(originals);
  expect((await recovery.preview()).defaults).toEqual(edited);
});

it("server actions return accessible validation/failure messages and confirm persistence", async () => {
  const { saveSettingsAction } = await import("@/features/settings/settings-actions");
  expect((await saveSettingsAction({ section: "focus", value: {} })).ok).toBe(false);
  expect((await saveSettingsAction({ section: "focus", value: { workMinutes: 30, breakMinutes: 5 } })).ok).toBe(true);
  expect((await service.get()).focus.workMinutes).toBe(30);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const query = vi.spyOn(db, "$transaction").mockRejectedValueOnce(new Error("private connection detail"));
  const result = await saveSettingsAction({ section: "focus", value: { workMinutes: 45, breakMinutes: 10 } });
  expect(result.ok).toBe(false); expect(result.message).not.toContain("private connection");
  expect((await service.get()).focus.workMinutes).toBe(30);
  query.mockRestore(); log.mockRestore();
});
