import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDistractionService } from "@/features/distractions/distraction-service";
import { DISTRACTION_TYPES } from "@/features/distractions/distraction-schemas";
import { createParkingService } from "@/features/parking-lot/parking-service";
import { createFocusService } from "@/features/focus/focus-service";
import type { FocusView } from "@/features/focus/focus-schemas";
import { createMissionService } from "@/features/missions/mission-service";
import { createProgressionService } from "@/features/progression/xp-service";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const fixture = temporaryDatabase();
const { db } = fixture;
const ownerId = "123e4567-e89b-42d3-a456-426614174000";
const otherOwner = "123e4567-e89b-42d3-a456-426614174001";
let now = new Date("2026-10-28T10:00:00Z");
const focus = createFocusService(db, () => new Date(now));
const distractions = createDistractionService(db, () => new Date(now));
const parking = createParkingService(db, () => new Date(now));
const missions = createMissionService(db);
const context = (session: FocusView, owner = ownerId) => ({ id: session.id, ownerId: owner, revision: session.revision });
const log = (session: FocusView, extra: Record<string, unknown> = {}) => ({ focus: context(session), requestId: randomUUID(), type: "PHONE", ...extra });
const thought = (extra: Record<string, unknown> = {}) => ({ title: "Investigate Kubernetes later", requestId: randomUUID(), category: "RESEARCH", ...extra });
const advance = (ms: number) => { now = new Date(now.getTime() + ms); };
async function start() {
  const mission = await missions.create({ title: "Current study mission", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-28", estimatedMinutes: 20 });
  const created = await focus.start({ missionId: mission.id, template: { workMinutes: 1, breakMinutes: 1 } });
  return focus.recover({ id: created.session.id, ownerId });
}
async function paused() { const session = await start(); advance(5000); return focus.pause(context(session)); }
async function completeInterval(session: FocusView) {
  for (let count = 0; count < 12; count++) { advance(5000); session = await focus.checkpoint(context(session)); }
  return session;
}
beforeAll(() => { fixture.migrate(); vi.doMock("@/lib/prisma", () => ({ prisma: db })); });
beforeEach(async () => { now = new Date("2026-10-28T10:00:00Z"); vi.clearAllMocks(); await fixture.reset(); });
afterAll(() => fixture.close());

describe("observed distractions", () => {
  it.each(Object.keys(DISTRACTION_TYPES))("persists supported type %s with UTC occurrence and Kolkata date", async type => {
    const session = await paused();
    const saved = await distractions.create(log(session, { type, note: "  Short observation  " }));
    expect(saved).toMatchObject({ focusSessionId: session.id, type, note: "Short observation", dateKey: "2026-10-28", occurredAt: now });
    expect(await db.distraction.findUnique({ where: { id: saved.id } })).toMatchObject({ id: saved.id });
  });
  it("accepts no note and rejects invalid type, excessive note, forged timestamps and missing sessions", async () => {
    const session = await paused();
    expect((await distractions.create(log(session))).note).toBeNull();
    for (const extra of [{ type: "UNKNOWN" }, { note: "x".repeat(501) }, { occurredAt: new Date() }, { dateKey: "1999-01-01" }, { requestId: "bad" }]) await expect(distractions.create(log(session, extra))).rejects.toThrow();
    await expect(distractions.create(log(session, { focus: { ...context(session), id: "cm123456789012345678901234" } }))).rejects.toThrow("no longer exists");
  });
  it("requires the existing authoritative pause before logging and excludes picker time", async () => {
    let session = await start(); advance(4000);
    await expect(distractions.create(log(session))).rejects.toThrow("Pause an open work interval");
    expect(await db.focusInterval.count()).toBe(0);
    session = await focus.pause(context(session));
    expect(session).toMatchObject({ status: "PAUSED", focusedSeconds: 4 });
    advance(120000);
    await distractions.create(log(session));
    expect(await focus.get({ id: session.id })).toMatchObject({ status: "PAUSED", focusedSeconds: 4 });
    session = await focus.resume(context(session)); advance(5000);
    expect((await focus.pause(context(session))).focusedSeconds).toBe(9);
  });
  it("does not produce a capture when the authoritative pause fails", async () => {
    const session = await start(); advance(4000);
    await db.$executeRawUnsafe(`CREATE TRIGGER fail_capture_pause BEFORE UPDATE ON FocusSession WHEN NEW.status = 'PAUSED' BEGIN SELECT RAISE(ABORT, 'controlled pause failure'); END`);
    try { await expect(focus.pause(context(session))).rejects.toThrow(); }
    finally { await db.$executeRawUnsafe(`DROP TRIGGER fail_capture_pause`); }
    expect(await db.distraction.count()).toBe(0);
    expect(await db.focusInterval.count()).toBe(0);
    expect(await focus.get({ id: session.id })).toMatchObject({ status: "RUNNING", focusedSeconds: 0 });
  });
  it("deduplicates retries and concurrent double clicks, including a confirmed retry after termination", async () => {
    const session = await paused(); const input = log(session);
    const results = await Promise.all(Array.from({ length: 6 }, () => distractions.create(input)));
    expect(new Set(results.map(row => row.id)).size).toBe(1); expect(await db.distraction.count()).toBe(1);
    await focus.end(context(session));
    expect((await distractions.create(input)).id).toBe(results[0].id);
    await expect(distractions.create(log(session))).rejects.toThrow("Pause an open work interval");
    await expect(distractions.create({ ...input, type: "YOUTUBE" })).rejects.toThrow("already used");
  });
  it("deduplicates the same creation request across independent processes", async () => {
    const session = await paused(); const input = log(session);
    const code = `import {PrismaClient} from './src/generated/prisma/client.ts'; import {PrismaBetterSqlite3} from '@prisma/adapter-better-sqlite3'; import {createDistractionService} from './src/features/distractions/distraction-service.ts'; const db=new PrismaClient({adapter:new PrismaBetterSqlite3({url:process.env.CAPTURE_TEST_URL})}); try {await createDistractionService(db).create(JSON.parse(process.env.CAPTURE_TEST_INPUT));} finally {await db.$disconnect();}`;
    const run = promisify(execFile);
    await Promise.all([1, 2].map(() => run(process.execPath, ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", code], { cwd: fixture.root, env: { ...process.env, CAPTURE_TEST_URL: fixture.url, CAPTURE_TEST_INPUT: JSON.stringify(input) } })));
    expect(await db.distraction.count()).toBe(1);
  });
  it("rejects stale revisions and tab ownership, and never changes session accounting", async () => {
    let session = await paused(); const old = session;
    session = await focus.resume(context(session));
    await expect(distractions.create(log(old))).rejects.toThrow("Pause an open work interval");
    session = await focus.pause(context(session));
    await expect(distractions.create(log(old))).rejects.toThrow("session changed");
    await expect(distractions.create(log(session, { focus: context(session, otherOwner) }))).rejects.toThrow("another tab");
    const before = await db.focusSession.findUniqueOrThrow({ where: { id: session.id } });
    await distractions.create(log(session));
    expect(await db.focusSession.findUnique({ where: { id: session.id } })).toEqual(before);
  });
  it("disables capture in active and paused breaks, and at finished interval boundaries", async () => {
    let session = await completeInterval(await start());
    await expect(distractions.create(log(session))).rejects.toThrow("Pause an open work interval");
    session = await focus.next(context(session));
    await expect(distractions.create(log(session))).rejects.toThrow("Pause an open work interval");
    session = await focus.pause(context(session));
    await expect(distractions.create(log(session))).rejects.toThrow("not breaks");
    await expect(parking.create(thought({ focus: context(session) }))).rejects.toThrow("not breaks");
  });
  it("uses the actual Kolkata event date, with deterministic summary ties and completed-session summaries", async () => {
    const session = await paused();
    now = new Date("2026-10-28T18:29:59.999Z"); const a = await distractions.create(log(session, { type: "YOUTUBE" }));
    now = new Date("2026-10-28T18:30:00.000Z"); const b = await distractions.create(log(session));
    expect(a.dateKey).toBe("2026-10-28"); expect(b.dateKey).toBe("2026-10-29");
    expect(await distractions.summary({ id: session.id })).toEqual({ total: 2, mostCommon: "Phone" });
    await distractions.create(log(session));
    expect((await focus.end(context(session))).distractionSummary).toEqual({ total: 3, mostCommon: "Phone" });
    expect(await db.distraction.count()).toBe(3);
  });
  it("keeps historic records when a linked mission is soft-deleted", async () => {
    const session = await paused(); await distractions.create(log(session));
    await missions.delete({ id: session.missionId }); await focus.end(context(session));
    expect(await distractions.summary({ id: session.id })).toEqual({ total: 1, mostCommon: "Phone" });
    await expect(db.focusSession.delete({ where: { id: session.id } })).rejects.toThrow();
  });
  it("includes the persisted summary when a complete work/break/work session finishes", async () => {
    let session = await paused(); await distractions.create(log(session, { type: "TIRED" }));
    session = await focus.resume(context(session));
    for (let step = 0; step < 11; step++) { advance(5000); session = await focus.checkpoint(context(session)); }
    session = await focus.next(context(session)); session = await completeInterval(session);
    session = await focus.next(context(session)); session = await completeInterval(session);
    expect(session).toMatchObject({ status: "COMPLETED", focusedSeconds: 120, distractionSummary: { total: 1, mostCommon: "Tired" } });
  });
  it("keeps a failed capture paused and retries without partial or duplicate event records", async () => {
    const session = await paused(); const input = log(session);
    await db.$executeRawUnsafe(`CREATE TRIGGER fail_distraction BEFORE INSERT ON Distraction BEGIN SELECT RAISE(ABORT, 'controlled capture failure'); END`);
    try { await expect(distractions.create(input)).rejects.toThrow(); }
    finally { await db.$executeRawUnsafe(`DROP TRIGGER fail_distraction`); }
    expect(await db.distraction.count()).toBe(0);
    expect(await focus.get({ id: session.id })).toMatchObject({ status: "PAUSED", focusedSeconds: 5 });
    const saved = await distractions.create(input);
    expect((await distractions.create(input)).id).toBe(saved.id);
    expect(await db.distraction.count()).toBe(1);
  });
});

describe("Parking Lot", () => {
  it("persists a trimmed optional-category thought and idempotent creation", async () => {
    const input = thought({ title: "  Investigate Kubernetes later  " });
    const item = await parking.create(input);
    expect(item).toMatchObject({ title: "Investigate Kubernetes later", category: "RESEARCH", reviewedAt: null, archivedAt: null, deletedAt: null, sourceFocusSessionId: null });
    expect((await parking.create(input)).id).toBe(item.id);
    expect((await parking.create({ title: "No category chosen", requestId: randomUUID() })).category).toBe("OTHER");
    expect(await parking.list("UNREVIEWED")).toHaveLength(2);
  });
  it.each(["", "   ", "x".repeat(201)])("rejects blank or overlong thought %#", async title => {
    await expect(parking.create(thought({ title }))).rejects.toThrow(); expect(await db.parkingLotItem.count()).toBe(0);
  });
  it("rejects invalid category, fabricated relationships/timestamps, and request identity reuse", async () => {
    for (const extra of [{ category: "CUSTOM" }, { reviewedAt: new Date() }, { sourceFocusSessionId: "cm123456789012345678901234" }]) await expect(parking.create(thought(extra))).rejects.toThrow();
    const input = thought(); await parking.create(input);
    await expect(parking.create({ ...input, title: "Different thought" })).rejects.toThrow("already used");
  });
  it("edits title/category without altering provenance or creation time", async () => {
    const item = await parking.create(thought());
    const updated = await parking.update({ id: item.id, title: "  Edited research  ", category: "LEARNING_IDEA" });
    expect(updated).toMatchObject({ title: "Edited research", category: "LEARNING_IDEA", createdAt: item.createdAt, sourceFocusSessionId: null });
    await expect(parking.update({ id: item.id, title: " ", category: "OTHER" })).rejects.toThrow();
  });
  it("marks reviewed/unreviewed idempotently and preserves review state when archiving", async () => {
    const item = await parking.create(thought());
    const reviewed = await parking.review({ id: item.id, reviewed: true }); advance(60000);
    expect((await parking.review({ id: item.id, reviewed: true })).reviewedAt).toEqual(reviewed.reviewedAt);
    const archived = await parking.archive({ id: item.id, archived: true }); advance(60000);
    expect((await parking.archive({ id: item.id, archived: true })).archivedAt).toEqual(archived.archivedAt);
    expect(await parking.list("UNREVIEWED")).toHaveLength(0); expect(await parking.list("REVIEWED")).toHaveLength(0); expect(await parking.list("ARCHIVED")).toHaveLength(1);
    const restored = await parking.archive({ id: item.id, archived: false });
    expect(restored).toMatchObject({ archivedAt: null, reviewedAt: reviewed.reviewedAt });
    expect(await parking.list("REVIEWED")).toHaveLength(1);
    await parking.review({ id: item.id, reviewed: false });
    expect(await parking.list("UNREVIEWED")).toHaveLength(1);
  });
  it("soft-deletes once, excludes all deleted views, and rejects edits to deleted thoughts", async () => {
    const item = await parking.create(thought()); const deleted = await parking.delete({ id: item.id }); advance(1000);
    expect((await parking.delete({ id: item.id })).deletedAt).toEqual(deleted.deletedAt);
    for (const status of ["UNREVIEWED", "REVIEWED", "ARCHIVED", "ALL"]) expect(await parking.list(status)).toHaveLength(0);
    expect(await db.parkingLotItem.count()).toBe(1);
    await expect(parking.update({ id: item.id, title: "Edited", category: "OTHER" })).rejects.toThrow("no longer available");
    await expect(parking.review({ id: item.id, reviewed: true })).rejects.toThrow();
    await expect(parking.archive({ id: item.id, archived: false })).rejects.toThrow();
  });
  it("sorts newest unreviewed thoughts first and keeps filters separate", async () => {
    const first = await parking.create(thought({ title: "First" })); advance(1000);
    const second = await parking.create(thought({ title: "Second" })); advance(1000);
    await parking.create(thought({ title: "Third" }));
    expect((await parking.list("UNREVIEWED")).map(item => item.title)).toEqual(["Third", "Second", "First"]);
    await parking.review({ id: first.id, reviewed: true }); await parking.archive({ id: second.id, archived: true });
    expect(await parking.list("UNREVIEWED")).toHaveLength(1); expect(await parking.list("REVIEWED")).toHaveLength(1); expect(await parking.list("ARCHIVED")).toHaveLength(1); expect(await parking.list("ALL")).toHaveLength(3);
    await expect(() => parking.list("UNKNOWN")).toThrow();
  });
  it("captures in Focus only after pause and excludes writing time without changing mission or XP", async () => {
    let session = await start(); advance(5000);
    await expect(parking.create(thought({ focus: context(session) }))).rejects.toThrow("Pause an open work interval");
    session = await focus.pause(context(session));
    const beforeMission = await db.mission.findUnique({ where: { id: session.missionId } });
    advance(180000);
    const input = thought({ focus: context(session) });
    const saved = await parking.create(input);
    expect(saved.sourceFocusSessionId).toBe(session.id);
    expect((await parking.create(input)).id).toBe(saved.id);
    await distractions.create(log(session));
    expect(await focus.get({ id: session.id })).toMatchObject({ status: "PAUSED", focusedSeconds: 5 });
    expect(await db.mission.findUnique({ where: { id: session.missionId } })).toEqual(beforeMission);
    expect(await db.mission.count()).toBe(1); expect(await db.xpTransaction.count()).toBe(0);
    expect((await createProgressionService(db).summary("2026-10-28")).totalXP).toBe(0);
    await focus.end(context(session));
    expect((await parking.list("ALL"))[0].sourceFocusSessionId).toBe(session.id);
    await expect(parking.create(thought({ focus: context(session) }))).rejects.toThrow("Pause an open work interval");
  });
  it("handles concurrent thought retries and rejects stale capture contexts", async () => {
    const session = await paused(); const input = thought({ focus: context(session) });
    const created = await Promise.all(Array.from({ length: 5 }, () => parking.create(input)));
    expect(new Set(created.map(item => item.id)).size).toBe(1);
    await focus.recover({ id: session.id, ownerId: otherOwner });
    await expect(parking.create(input)).rejects.toThrow("another tab");
  });
  it("rolls back a failed thought insert without changing work time and retries once", async () => {
    const session = await paused(); const input = thought({ focus: context(session) });
    await db.$executeRawUnsafe(`CREATE TRIGGER fail_thought BEFORE INSERT ON ParkingLotItem BEGIN SELECT RAISE(ABORT, 'controlled thought failure'); END`);
    try { await expect(parking.create(input)).rejects.toThrow(); }
    finally { await db.$executeRawUnsafe(`DROP TRIGGER fail_thought`); }
    expect(await db.parkingLotItem.count()).toBe(0);
    expect(await focus.get({ id: session.id })).toMatchObject({ status: "PAUSED", focusedSeconds: 5 });
    const saved = await parking.create(input); expect((await parking.create(input)).id).toBe(saved.id);
    expect(await db.parkingLotItem.count()).toBe(1);
  });
  it("validates actions and revalidates the corresponding route", async () => {
    const distractionActions = await import("@/features/distractions/distraction-actions");
    const parkingActions = await import("@/features/parking-lot/parking-actions");
    const { revalidatePath } = await import("next/cache");
    expect(await parkingActions.createParkingAction(thought({ title: " " }))).toMatchObject({ ok: false });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await parkingActions.createParkingAction(thought())).toMatchObject({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/parking-lot");
    const session = await paused();
    expect(await distractionActions.createDistractionAction(log(session))).toMatchObject({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/focus");
  });
});
