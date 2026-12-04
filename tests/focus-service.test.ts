import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFocusService } from "@/features/focus/focus-service";
import { createMissionService } from "@/features/missions/mission-service";
import { createProgressionService } from "@/features/progression/xp-service";
import type { FocusView } from "@/features/focus/focus-schemas";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const fixture = temporaryDatabase();
const { db } = fixture;
const ownerId = "123e4567-e89b-42d3-a456-426614174000";
const anotherOwner = "123e4567-e89b-42d3-a456-426614174001";
let instant = new Date("2026-10-28T10:00:00Z");
const service = createFocusService(db, () => new Date(instant));
const missions = createMissionService(db);
const input = { title: "Arrays and HashMaps", description: "Work through examples", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-28", estimatedMinutes: 20 };
const transition = (session: FocusView, owner = ownerId) => ({ id: session.id, ownerId: owner, revision: session.revision });
const moveClock = (milliseconds: number) => { instant = new Date(instant.getTime() + milliseconds); };
async function start(template = { workMinutes: 1, breakMinutes: 1 }) {
  const mission = await missions.create(input);
  const { session } = await service.start({ missionId: mission.id, template });
  return service.recover({ id: session.id, ownerId });
}
async function runFor(session: FocusView, milliseconds: number) {
  for (let left = milliseconds; left > 0;) {
    const step = Math.min(5000, left); moveClock(step); left -= step;
    session = await service.checkpoint(transition(session));
  }
  return session;
}
beforeAll(() => { fixture.migrate(); vi.doMock("@/lib/prisma", () => ({ prisma: db })); });
beforeEach(async () => { instant = new Date("2026-10-28T10:00:00Z"); vi.clearAllMocks(); await fixture.reset(); });
afterAll(() => fixture.close());

describe("persistent focus sessions", () => {
  it("starts once, snapshots context/configuration, and does not credit creation or estimates", async () => {
    const session = await start();
    expect(session).toMatchObject({ missionTitle: input.title, missionDescription: input.description, status: "RUNNING", focusedSeconds: 0, plannedWorkSeconds: 120, plannedBreakSeconds: 60 });
    await db.appSettings.update({ where: { id: 1 }, data: { focusTemplate: { workMinutes: 45, breakMinutes: 10 } } });
    expect((await service.get({ id: session.id })).plan[0].seconds).toBe(60);
    expect(await service.template()).toEqual({ workMinutes: 45, breakMinutes: 10 });
    expect((await db.mission.findUniqueOrThrow({ where: { id: session.missionId } })).actualMinutes).toBeNull();
  });
  it("returns the same session for duplicate/concurrent starts and explicitly identifies another mission", async () => {
    const first = await missions.create(input); const second = await missions.create(input);
    const results = await Promise.all(Array.from({ length: 6 }, () => service.start({ missionId: first.id })));
    expect(new Set(results.map(result => result.session.id)).size).toBe(1);
    expect(await db.focusSession.count()).toBe(1);
    expect(await service.start({ missionId: second.id })).toMatchObject({ conflict: true, session: { missionId: first.id } });
  });
  it("prevents independent processes from opening two sessions", async () => {
    const mission = await missions.create(input);
    const code = `import { PrismaClient } from './src/generated/prisma/client.ts'; import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'; import { createFocusService } from './src/features/focus/focus-service.ts'; const db = new PrismaClient({adapter:new PrismaBetterSqlite3({url:process.env.FOCUS_TEST_URL})}); try { await createFocusService(db).start({missionId:process.env.FOCUS_TEST_MISSION}); } finally { await db.$disconnect(); }`;
    const run = promisify(execFile);
    await Promise.all([1, 2].map(() => run(process.execPath, ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", code], { cwd: fixture.root, env: { ...process.env, FOCUS_TEST_URL: fixture.url, FOCUS_TEST_MISSION: mission.id } })));
    expect(await db.focusSession.count({ where: { openSlot: 1 } })).toBe(1);
  });
  it("enforces the open-slot database uniqueness backstop", async () => {
    const session = await start();
    const row = await db.focusSession.findUniqueOrThrow({ where: { id: session.id } });
    await expect(db.focusSession.create({ data: { missionId: row.missionId, missionTitle: row.missionTitle, plannedWorkSeconds: row.plannedWorkSeconds, plannedBreakSeconds: row.plannedBreakSeconds, configurationSnapshot: row.configurationSnapshot! } })).rejects.toThrow();
  });
  it("pauses once, excludes paused time, and safely resumes duplicate requests", async () => {
    let session = await start(); moveClock(6000);
    const original = transition(session);
    session = await service.pause(original);
    expect(session).toMatchObject({ status: "PAUSED", focusedSeconds: 6 });
    moveClock(60000);
    expect(await service.pause(original)).toMatchObject({ focusedSeconds: 6 });
    expect((await service.checkpoint(transition(session))).focusedSeconds).toBe(6);
    const resume = transition(session);
    session = await service.resume(resume);
    expect(await service.resume(resume)).toMatchObject({ revision: session.revision, focusedSeconds: 6 });
    session = await runFor(session, 5000);
    expect(session.focusedSeconds).toBe(11);
    // A delayed pause from before Resume cannot pause or credit the new run.
    expect(await service.pause(original)).toMatchObject({ status: "RUNNING", focusedSeconds: 11 });
  });
  it("ends early idempotently, keeps legitimate work, and never resumes a terminal session", async () => {
    const session = await start(); moveClock(7250);
    const request = transition(session);
    const ended = await service.end(request);
    expect(ended).toMatchObject({ status: "ENDED_EARLY", focusedSeconds: 7 });
    expect(await service.end(request)).toEqual(ended);
    await expect(service.resume(transition(ended))).rejects.toThrow("has ended");
    expect(await service.open()).toBeNull();
    expect((await service.start({ missionId: session.missionId })).session.id).not.toBe(session.id);
  });
  it("serializes concurrent acknowledgments and termination without duplicate slices", async () => {
    let session = await start(); moveClock(5000);
    const request = transition(session);
    const acknowledgments = await Promise.all(Array.from({ length: 5 }, () => service.checkpoint(request)));
    expect(acknowledgments.every(result => result.focusedSeconds === 5)).toBe(true);
    expect(await db.focusInterval.count()).toBe(1);
    session = acknowledgments[0]; moveClock(2000);
    const ends = await Promise.all(Array.from({ length: 5 }, () => service.end(transition(session))));
    expect(ends.every(result => result.status === "ENDED_EARLY" && result.focusedSeconds === 7)).toBe(true);
    expect(await db.focusInterval.count()).toBe(2);
  });
  it("does not change session state or award unattended time on read/prefetch", async () => {
    const session = await start(); moveClock(3600000);
    expect(await service.open()).toMatchObject({ status: "RUNNING", revision: session.revision, focusedSeconds: 0 });
    expect(await service.get({ id: session.id })).toMatchObject({ status: "RUNNING", revision: session.revision, focusedSeconds: 0 });
    expect(await db.focusInterval.count()).toBe(0);
    expect(await service.recover({ id: session.id, ownerId: anotherOwner })).toMatchObject({ status: "PAUSED", focusedSeconds: 0 });
  });
  it("requires explicit Next, does not double-advance, excludes breaks, and completes both work intervals", async () => {
    let session = await runFor(await start(), 60000);
    expect(session).toMatchObject({ status: "READY", focusedSeconds: 60, currentIntervalIndex: 0 });
    moveClock(60000);
    session = await service.checkpoint(transition(session));
    expect(session.focusedSeconds).toBe(60);
    const next = transition(session);
    session = await service.next(next);
    expect(await service.next(next)).toMatchObject({ currentIntervalIndex: 1, status: "RUNNING" });
    session = await runFor(session, 60000);
    expect(session).toMatchObject({ status: "READY", focusedSeconds: 60, currentIntervalIndex: 1 });
    session = await service.next(transition(session));
    session = await runFor(session, 60000);
    expect(session).toMatchObject({ status: "COMPLETED", focusedSeconds: 120, currentIntervalIndex: 2 });
    expect(await service.open()).toBeNull();
    expect(await service.recordedDay(input.dateKey)).toBe(120);
    expect((await db.mission.findUniqueOrThrow({ where: { id: session.missionId } })).status).toBe("PENDING");
    expect(await db.xpTransaction.count()).toBe(0);
  });
  it("caps the last work acknowledgment at the interval boundary", async () => {
    let session = await runFor(await start(), 55000); moveClock(10000);
    session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "READY", focusedSeconds: 60, intervalElapsedMilliseconds: 60000 });
  });
  it("refresh recovery preserves only acknowledged time and changes controller ownership", async () => {
    let session = await runFor(await start(), 5000); moveClock(3000);
    const old = transition(session);
    session = await service.recover({ id: session.id, ownerId: anotherOwner });
    expect(session).toMatchObject({ status: "PAUSED", pauseReason: "RECOVERY", focusedSeconds: 5 });
    await expect(service.checkpoint(old)).rejects.toThrow("another tab");
    const again = await service.recover({ id: session.id, ownerId: anotherOwner });
    expect(again.revision).toBe(session.revision);
    moveClock(60000);
    expect((await service.checkpoint(transition(session, anotherOwner))).focusedSeconds).toBe(5);
  });
  it("does not credit unexpected closure, long suspension, or reconnect gaps", async () => {
    let session = await runFor(await start(), 5000); moveClock(3600000);
    session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "PAUSED", pauseReason: "STALE", focusedSeconds: 5 });
    const ended = await service.end(transition(session));
    expect(ended).toMatchObject({ status: "INTERRUPTED", focusedSeconds: 5 });
  });
  it("preserves legacy explicit background pause requests and waits for Resume", async () => {
    let session = await start(); moveClock(2000);
    session = await service.pause({ ...transition(session), reason: "BACKGROUND" });
    expect(session).toMatchObject({ status: "PAUSED", pauseReason: "BACKGROUND", focusedSeconds: 2 });
    moveClock(5000);
    expect((await service.checkpoint(transition(session))).focusedSeconds).toBe(2);
    session = await service.resume(transition(session));
    expect((await runFor(session, 5000)).focusedSeconds).toBe(7);
  });
  it("records several minutes of background study with once-per-minute throttled heartbeats", async () => {
    let session = await start({ workMinutes: 20, breakMinutes: 5 });
    for (let minute = 0; minute < 8; minute++) {
      moveClock(60_000);
      const request = transition(session);
      const responses = await Promise.all([service.checkpoint(request), service.checkpoint(request)]);
      session = responses[0];
      expect(responses[1]).toEqual(session);
      expect(session.status).toBe("RUNNING");
    }
    expect(session.focusedSeconds).toBe(480);
    expect(await db.focusInterval.count()).toBe(8);
    const slices = await db.focusInterval.findMany({ orderBy: { startedAt: "asc" } });
    for (let index = 1; index < slices.length; index++) expect(slices[index].startedAt).toEqual(slices[index - 1].endedAt);
    expect(await service.recordedDay(input.dateKey)).toBe(480);
    expect(await db.xpTransaction.count()).toBe(0);
    expect((await db.mission.findUniqueOrThrow({ where: { id: session.missionId } })).status).toBe("PENDING");
  });
  it("pauses after laptop sleep/freeze beyond the grace window, preserves saved work and requires explicit resume", async () => {
    let session = await start({ workMinutes: 20, breakMinutes: 5 });
    moveClock(60_000); session = await service.checkpoint(transition(session));
    moveClock(15 * 60_000);
    const request = transition(session);
    session = await service.checkpoint(request);
    expect(session).toMatchObject({ status: "PAUSED", pauseReason: "STALE", focusedSeconds: 60, checkpointAt: null });
    expect(await service.checkpoint(request)).toEqual(session);
    moveClock(5 * 60_000);
    expect((await service.checkpoint(transition(session))).focusedSeconds).toBe(60);
    session = await service.resume(transition(session));
    moveClock(60_000); session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "RUNNING", focusedSeconds: 120 });
    expect(await db.focusInterval.count()).toBe(2);
  });
  it("bounds background work/break credit at each interval and never auto-advances", async () => {
    let session = await start(); moveClock(90_000);
    session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "READY", focusedSeconds: 60, currentIntervalIndex: 0 });
    moveClock(10 * 60_000);
    session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "READY", focusedSeconds: 60, currentIntervalIndex: 0 });
    session = await service.next(transition(session)); moveClock(90_000);
    session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "READY", focusedSeconds: 60, currentIntervalIndex: 1 });
    session = await service.next(transition(session)); moveClock(90_000);
    session = await service.checkpoint(transition(session));
    expect(session).toMatchObject({ status: "COMPLETED", focusedSeconds: 120, currentIntervalIndex: 2 });
    expect(await service.recordedDay(input.dateKey)).toBe(120);
  });
  it("discards the uncertain crash tail and rejects a previous tab's later heartbeat", async () => {
    let session = await start({ workMinutes: 20, breakMinutes: 5 });
    moveClock(60_000); session = await service.checkpoint(transition(session));
    const previousRequest = transition(session);
    moveClock(60_000);
    session = await service.recover({ id: session.id, ownerId: anotherOwner });
    expect(session).toMatchObject({ status: "PAUSED", pauseReason: "RECOVERY", focusedSeconds: 60 });
    await expect(service.checkpoint(previousRequest)).rejects.toThrow("another tab");
    expect(await db.focusInterval.count()).toBe(1);
  });
  it("splits real work around Kolkata midnight independently of mission date/rescheduling", async () => {
    instant = new Date("2026-10-28T18:29:57Z");
    let session = await start(); moveClock(6000);
    session = await service.pause(transition(session));
    expect(session.focusedSeconds).toBe(6);
    expect(await service.recordedDay("2026-10-28")).toBe(3);
    expect(await service.recordedDay("2026-10-29")).toBe(3);
    await missions.reschedule({ id: session.missionId, dateKey: "2026-10-30" });
    expect(await service.recordedDay("2026-10-30")).toBe(0);
  });
  it("retains context/history when the linked mission is completed or soft-deleted", async () => {
    let session = await runFor(await start(), 5000);
    await missions.complete({ id: session.missionId });
    const xp = (await createProgressionService(db).summary(input.dateKey)).totalXP;
    session = await service.pause(transition(session));
    expect((await createProgressionService(db).summary(input.dateKey)).totalXP).toBe(xp);
    await missions.delete({ id: session.missionId });
    session = await service.resume(transition(session));
    session = await runFor(session, 5000);
    expect(await service.end(transition(session))).toMatchObject({ missionTitle: input.title, focusedSeconds: 10 });
    expect(await db.focusInterval.count()).toBeGreaterThan(0);
    expect((await db.mission.findUniqueOrThrow({ where: { id: session.missionId } })).deletedAt).not.toBeNull();
    await expect(db.mission.delete({ where: { id: session.missionId } })).rejects.toThrow();
  });
  it("rejects new sessions for completed/deleted/missing missions and forged state or owners", async () => {
    const mission = await missions.create(input);
    await missions.complete({ id: mission.id });
    await expect(service.start({ missionId: mission.id })).rejects.toThrow("pending mission");
    await missions.delete({ id: mission.id });
    await expect(service.start({ missionId: mission.id })).rejects.toThrow("pending mission");
    await expect(service.start({ missionId: "cm123456789012345678901234" })).rejects.toThrow("no longer exists");
    const session = await start();
    await expect(service.checkpoint({ ...transition(session), focusedSeconds: 9999 })).rejects.toThrow();
    await expect(service.resume(transition(session, anotherOwner))).rejects.toThrow("another tab");
    await expect(service.end({ ...transition(session), revision: -1 })).rejects.toThrow();
    await expect(service.get({ id: "bad" })).rejects.toThrow();
  });
  it("rolls back both slice and counter when a database write fails; retry cannot double-credit", async () => {
    const session = await start(); moveClock(5000);
    await db.$executeRawUnsafe(`CREATE TRIGGER fail_focus BEFORE UPDATE ON FocusSession WHEN NEW.intervalElapsedMilliseconds > 0 BEGIN SELECT RAISE(ABORT, 'controlled focus failure'); END`);
    await expect(service.checkpoint(transition(session))).rejects.toThrow();
    expect(await db.focusInterval.count()).toBe(0);
    expect((await service.get({ id: session.id })).intervalElapsedMilliseconds).toBe(0);
    await db.$executeRawUnsafe(`DROP TRIGGER fail_focus`);
    expect(await service.checkpoint(transition(session))).toMatchObject({ focusedSeconds: 5 });
    expect(await service.checkpoint(transition(session))).toMatchObject({ focusedSeconds: 5 });
  });
  it("validates actions and revalidates dashboard reads without rerendering on each heartbeat", async () => {
    const actions = await import("@/features/focus/focus-actions");
    const { revalidatePath } = await import("next/cache");
    expect(await actions.startFocusAction({ missionId: "bad" })).toMatchObject({ ok: false });
    const mission = await missions.create(input);
    const result = await actions.startFocusAction({ missionId: mission.id });
    expect(result.ok).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/today"); expect(revalidatePath).toHaveBeenCalledWith("/week");
    vi.clearAllMocks();
    if (!result.ok) throw new Error("Expected focus session");
    const claimed = await actions.recoverFocusAction({ id: result.session.id, ownerId });
    if (!claimed.ok) throw new Error("Expected recovered session");
    expect(await actions.checkpointFocusAction(transition(claimed.session))).toMatchObject({ ok: true });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
