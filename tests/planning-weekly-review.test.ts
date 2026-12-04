import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMissionService } from "@/features/missions/mission-service";
import { createPlanningService } from "@/features/missions/planning-service";
import { createFocusService } from "@/features/focus/focus-service";
import { createRecoveryService } from "@/features/recovery/recovery-service";
import { createWeeklyReviewService } from "@/features/reviews/weekly-review-service";
import { createParkingService } from "@/features/parking-lot/parking-service";
import { createAnalyticsService } from "@/features/analytics/analytics-service";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
const fixture = temporaryDatabase(), { db } = fixture;
let now = new Date("2026-11-02T10:00:00Z");
const clock = () => new Date(now), monday = "2026-11-02", tomorrow = "2026-11-03";
const missions = createMissionService(db), planning = createPlanningService(db, clock), focus = createFocusService(db, clock);
const reviews = createWeeklyReviewService(db, clock), parking = createParkingService(db, clock);
const fields = (extra = {}) => ({ title: "A smaller task", category: "DSA", priority: "MUST_DO", dateKey: monday, estimatedMinutes: 15, ...extra });
const create = (extra = {}) => missions.create(fields(extra));
beforeAll(() => fixture.migrate());
beforeEach(async () => { now = new Date("2026-11-02T10:00:00Z"); await fixture.reset(); });
afterAll(() => fixture.close());

describe("atomic pending mission planning", () => {
  it("carries the same mission forward, validates future dates and keeps normal rescheduling available", async () => {
    const original = await create();
    await expect(planning.move({ id: original.id, dateKey: "2026-11-01", carryForward: true })).rejects.toThrow("Carry Forward");
    const moved = await planning.move({ id: original.id, dateKey: tomorrow, carryForward: true });
    expect(moved.id).toBe(original.id); expect(moved.dateKey).toBe(tomorrow);
    expect((await planning.move({ id: original.id, dateKey: tomorrow, carryForward: true })).id).toBe(original.id);
    expect((await planning.move({ id: original.id, dateKey: monday })).dateKey).toBe(monday);
    expect(await db.mission.count()).toBe(1); expect(await db.xpTransaction.count()).toBe(0);
  });
  it("enforces 3+2 capacity including completed missions and serializes competing moves", async () => {
    const a = await create({ dateKey: tomorrow }), b = await create({ dateKey: tomorrow });
    await missions.complete({ id: a.id });
    const source1 = await create(), source2 = await create();
    const results = await Promise.allSettled([source1, source2].map(item => planning.move({ id: item.id, dateKey: tomorrow })));
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect((await missions.listDay(tomorrow)).filter(item => item.priority === "MUST_DO")).toHaveLength(3);
    await create({ dateKey: tomorrow, priority: "OPTIONAL" }); await create({ dateKey: tomorrow, priority: "OPTIONAL" });
    const optional = await create({ priority: "OPTIONAL" });
    await expect(planning.move({ id: optional.id, dateKey: tomorrow })).rejects.toThrow("2 Optional");
    expect(await db.xpTransaction.count()).toBe(1);
    expect(b.status).toBe("PENDING");
  });
  it("drops idempotently without deletion or XP and frees active capacity", async () => {
    const original = await create(); await create(); await create();
    await expect(create()).rejects.toThrow("3 Must-Do");
    const dropped = await planning.drop({ id: original.id });
    expect(dropped.droppedAt).not.toBeNull(); expect(dropped.deletedAt).toBeNull();
    expect((await planning.drop({ id: original.id })).droppedAt).toEqual(dropped.droppedAt);
    await create(); expect(await missions.listDay(monday)).toHaveLength(3);
    expect(await db.mission.count()).toBe(4); expect(await db.xpTransaction.count()).toBe(0);
  });
  it("replaces into a full day by freeing the original slot and deduplicates concurrent retries", async () => {
    const original = await create(); await create(); await create();
    const input = { id: original.id, requestId: randomUUID(), mission: fields({ title: "Different useful work" }) };
    const results = await Promise.all(Array.from({ length: 5 }, () => planning.replace(input)));
    expect(new Set(results.map(item => item.id)).size).toBe(1);
    const old = await db.mission.findUniqueOrThrow({ where: { id: original.id } });
    expect(old.replacedByMissionId).toBe(results[0].id); expect(old.replacementRequestId).toBe(input.requestId); expect(old.droppedAt).not.toBeNull();
    expect(await missions.listDay(monday)).toHaveLength(3); expect(await db.mission.count()).toBe(4);
    expect((await planning.replace({ ...input, mission: fields({ title: "Changed retry payload" }) })).id).toBe(results[0].id);
    await expect(planning.replace({ ...input, requestId: randomUUID() })).rejects.toThrow("no longer");
    expect(await db.xpTransaction.count()).toBe(0);
  });
  it("rolls back replacement on destination capacity failure and on insert failure after the drop", async () => {
    const original = await create();
    for (let index = 0; index < 3; index++) await create({ dateKey: tomorrow });
    await expect(planning.replace({ id: original.id, requestId: randomUUID(), mission: fields({ title: "Full destination", dateKey: tomorrow }) })).rejects.toThrow("3 Must-Do");
    expect((await db.mission.findUniqueOrThrow({ where: { id: original.id } })).droppedAt).toBeNull();
    await db.$executeRawUnsafe(`CREATE TRIGGER reject_replacement BEFORE INSERT ON Mission WHEN NEW.title = 'Fail insertion' BEGIN SELECT RAISE(ABORT, 'controlled failure'); END`);
    const request = { id: original.id, requestId: randomUUID(), mission: fields({ title: "Fail insertion" }) };
    try { await expect(planning.replace(request)).rejects.toThrow(); } finally { await db.$executeRawUnsafe('DROP TRIGGER reject_replacement'); }
    expect(await db.mission.findUniqueOrThrow({ where: { id: original.id } })).toMatchObject({ droppedAt: null, replacedByMissionId: null, replacementRequestId: null });
    expect((await planning.replace(request)).title).toBe("Fail insertion");
  });
  it("protects completed and open-Focus missions from every new planning action", async () => {
    const completed = await create(); await missions.complete({ id: completed.id });
    const active = await create(); const opened = await focus.start({ missionId: active.id });
    for (const item of [completed, active]) {
      await expect(planning.move({ id: item.id, dateKey: tomorrow })).rejects.toThrow();
      await expect(planning.drop({ id: item.id })).rejects.toThrow();
      await expect(planning.replace({ id: item.id, requestId: randomUUID(), mission: fields({ title: "Replacement" }) })).rejects.toThrow();
    }
    expect(await db.focusSession.findUniqueOrThrow({ where: { id: opened.session.id } })).toMatchObject({ missionId: active.id, status: "PAUSED", revision: 0 });
    expect(await db.xpTransaction.count()).toBe(1); expect((await missions.listDay(monday))).toHaveLength(2);
  });
  it("retains recovery lineage and acknowledged focus history when replacing a recovery mission", async () => {
    const recovery = createRecoveryService(db, clock), preview = await recovery.preview();
    const plan = await recovery.activate({ dateKey: monday, expectedVersion: preview.expectedVersion, replaceIds: [], missions: [{ title: "Recovery task", category: "DSA", estimatedMinutes: 10 }] });
    const original = (await missions.listDay(monday))[0];
    const ownerId = randomUUID(); let session = (await focus.start({ missionId: original.id })).session;
    session = await focus.recover({ id: session.id, ownerId }); now = new Date(now.getTime() + 30_000);
    session = await focus.end({ id: session.id, ownerId, revision: session.revision });
    const replacement = await planning.replace({ id: original.id, requestId: randomUUID(), mission: fields({ title: "A different priority", category: "CORE_CS" }) });
    expect(await db.recoveryPlan.findUniqueOrThrow({ where: { id: plan.id } })).toEqual(plan);
    expect(await db.mission.findUniqueOrThrow({ where: { id: original.id } })).toMatchObject({ recoveryPlanId: plan.id, replacedByMissionId: replacement.id });
    expect((await focus.get({ id: session.id })).focusedSeconds).toBe(30);
    expect((await createAnalyticsService(db, clock).weekly()).current.focusMilliseconds).toBe(30_000);
    expect(await db.xpTransaction.count()).toBe(0);
  });
  it("rejects forged fields, identical replacements and reuse of an idempotency key for another original", async () => {
    const original = await create(), other = await create();
    await expect(planning.replace({ id: original.id, requestId: randomUUID(), mission: fields() })).rejects.toThrow("different title");
    await expect(planning.move({ id: original.id, dateKey: tomorrow, focusedSeconds: 999 })).rejects.toThrow();
    const request = { id: original.id, requestId: randomUUID(), mission: fields({ title: "New work" }) };
    await planning.replace(request);
    await expect(planning.replace({ ...request, id: other.id })).rejects.toThrow("already used");
    expect((await db.mission.findUniqueOrThrow({ where: { id: other.id } })).droppedAt).toBeNull();
  });
});

describe("weekly reflection and existing Parking Lot state", () => {
  it("saves optional fields before Sunday and edits/retries exactly one row without awarding XP", async () => {
    const first = await reviews.save({ weekStartDateKey: monday });
    expect(first).toMatchObject({ worked: "", didNotWork: "", biggestObstacle: "", nextWeekChange: "" });
    const updates = await Promise.all(Array.from({ length: 4 }, () => reviews.save({ weekStartDateKey: monday, worked: "  Started small  ", nextWeekChange: "Start earlier" })));
    expect(updates.every(item => item.id === first.id)).toBe(true);
    expect(await reviews.get(monday)).toMatchObject({ id: first.id, worked: "Started small", nextWeekChange: "Start earlier" });
    expect(await db.weeklyReview.count()).toBe(1); expect(await db.xpTransaction.count()).toBe(0); expect(await db.mission.count()).toBe(0);
    expect(await reviews.recent()).toEqual([{ weekStartDateKey: monday }]);
  });
  it("validates Monday keys, date ranges, year boundaries, future weeks and reflection lengths", async () => {
    await expect(reviews.save({ weekStartDateKey: tomorrow })).rejects.toThrow("Monday");
    await expect(reviews.save({ weekStartDateKey: "2026-11-09" })).rejects.toThrow("current week");
    await expect(reviews.save({ weekStartDateKey: "2026-02-30" })).rejects.toThrow();
    await expect(reviews.save({ weekStartDateKey: monday, worked: "x".repeat(1001) })).rejects.toThrow();
    now = new Date("2027-01-01T10:00:00Z");
    expect((await reviews.save({ weekStartDateKey: "2026-12-28" })).weekStartDateKey).toBe("2026-12-28");
  });
  it("keeps review statistics live and provisional rather than storing redundant aggregates", async () => {
    await reviews.save({ weekStartDateKey: monday, worked: "A useful start" });
    const item = await create(); await missions.complete({ id: item.id });
    const stats = await createAnalyticsService(db, clock).weekly(monday);
    expect(stats).toMatchObject({ inProgress: true, current: { xp: 100, completedMissions: 1, consistency: { lost: 0, finalized: 0 } } });
    const row = await reviews.get(monday);
    expect(row).not.toHaveProperty("xp"); expect(row).not.toHaveProperty("focusMilliseconds");
    await missions.reopen({ id: item.id });
    expect((await createAnalyticsService(db, clock).weekly(monday)).current.xp).toBe(0);
    expect((await reviews.get(monday))?.worked).toBe("A useful start");
  });
  it("reviews and archives original thought identities, while untouched thoughts stay unreviewed", async () => {
    const thought = async (title: string) => parking.create({ title, category: "LEARNING_IDEA", requestId: randomUUID() });
    const reviewed = await thought("Review this"), archived = await thought("Archive this"), later = await thought("Leave for later");
    const first = await parking.review({ id: reviewed.id, reviewed: true });
    expect((await parking.review({ id: reviewed.id, reviewed: true })).reviewedAt).toEqual(first.reviewedAt);
    await parking.archive({ id: archived.id, archived: true });
    expect((await parking.list("UNREVIEWED")).map(item => item.id)).toEqual([later.id]);
    expect(await db.parkingLotItem.count()).toBe(3); expect(await db.mission.count()).toBe(0); expect(await db.xpTransaction.count()).toBe(0);
    expect((await db.parkingLotItem.findUniqueOrThrow({ where: { id: later.id } })).reviewedAt).toBeNull();
  });
});
