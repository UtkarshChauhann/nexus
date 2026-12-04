import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnalyticsService } from "@/features/analytics/analytics-service";
import { createMissionService } from "@/features/missions/mission-service";
import { createFocusService } from "@/features/focus/focus-service";
import { createDistractionService } from "@/features/distractions/distraction-service";
import { createRecoveryService } from "@/features/recovery/recovery-service";
import type { FocusView } from "@/features/focus/focus-schemas";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
const fixture = temporaryDatabase(), { db } = fixture;
const today = "2026-10-30", ownerId = "123e4567-e89b-42d3-a456-426614174000";
let now = new Date("2026-10-30T10:00:00Z");
const clock = () => new Date(now);
const analytics = createAnalyticsService(db, clock), missions = createMissionService(db), focus = createFocusService(db, clock);
const distractions = createDistractionService(db, clock), recovery = createRecoveryService(db, clock);
const mission = (extra = {}) => missions.create({ title: "Arrays and HashMaps", category: "DSA", priority: "MUST_DO", dateKey: today, estimatedMinutes: 20, ...extra });
const context = (session: FocusView) => ({ id: session.id, ownerId, revision: session.revision });
const advance = (milliseconds: number) => { now = new Date(now.getTime() + milliseconds); };
async function start(missionId: string, template = { workMinutes: 20, breakMinutes: 5 }) {
  const created = await focus.start({ missionId, template });
  return focus.recover({ id: created.session.id, ownerId });
}
const day = async (date = today) => (await analytics.heatmap()).days.find(day => day.dateKey === date)!;
beforeAll(() => fixture.migrate());
beforeEach(async () => { now = new Date("2026-10-30T10:00:00Z"); await fixture.reset(); });
afterAll(() => fixture.close());

describe("read-only persisted analytics", () => {
  it("handles an empty database with neutral cells, zero ratios and unavailable average/comparison", async () => {
    const heatmap = await analytics.heatmap(), week = await analytics.weekly();
    expect(heatmap.days).toHaveLength(91);
    expect(heatmap.days.every(day => day.xp === 0 && day.intensity === 0 && day.progress.mustDoPercentage === 0)).toBe(true);
    expect(week.current).toMatchObject({ hasActivity: false, averageSessionMilliseconds: null, mustDoPercentage: 0, optionalPercentage: 0 });
    expect(week.previous?.hasActivity).toBe(false);
    expect(week.streak.current).toBe(0);
    expect(await db.mission.count()).toBe(0);
  });
  it("aggregates append-only awards/reversals without double-counting repeated completion", async () => {
    const item = await mission();
    await missions.complete({ id: item.id }); await missions.complete({ id: item.id });
    expect((await day()).xp).toBe(100);
    await missions.reopen({ id: item.id }); expect((await day()).xp).toBe(0);
    await missions.complete({ id: item.id });
    expect(await day()).toMatchObject({ xp: 100, xpEntries: 3, intensity: 1 });
    expect((await analytics.weekly()).current.completedMissions).toBe(1);
  });
  it("moves completed mission/XP attribution when rescheduled without moving recorded focus", async () => {
    const item = await mission({ dateKey: "2026-10-28" });
    now = new Date("2026-10-28T10:00:00Z"); let session = await start(item.id);
    advance(60_000); session = await focus.checkpoint(context(session)); await focus.end(context(session));
    await missions.complete({ id: item.id }); await missions.reschedule({ id: item.id, dateKey: "2026-10-29" });
    now = new Date("2026-10-30T10:00:00Z");
    expect(await day("2026-10-28")).toMatchObject({ xp: 0, focusMilliseconds: 60_000, completedMissions: [] });
    const rescheduled = await day("2026-10-29");
    expect(rescheduled).toMatchObject({ xp: 100, focusMilliseconds: 0, progress: { overallCompleted: 1 } });
    expect(rescheduled.completedMissions[0].id).toBe(item.id);
  });
  it("excludes soft-deleted missions and reversed XP but preserves their focus and category", async () => {
    const item = await mission(); let session = await start(item.id);
    advance(30_000); session = await focus.checkpoint(context(session)); await focus.end(context(session));
    await missions.complete({ id: item.id }); await missions.delete({ id: item.id });
    const result = await analytics.weekly();
    expect(result.current).toMatchObject({ plannedMissions: 0, completedMissions: 0, xp: 0, focusMilliseconds: 30_000 });
    expect(result.current.categories.find(item => item.category === "DSA")?.milliseconds).toBe(30_000);
    expect((await day()).completedMissions).toEqual([]);
  });
  it("uses the recovery board denominator while retaining work on a replaced pending mission", async () => {
    const original = await mission(); let session = await start(original.id);
    advance(15_000); session = await focus.checkpoint(context(session)); await focus.end(context(session));
    const preview = await recovery.preview();
    await recovery.activate({ dateKey: today, expectedVersion: preview.expectedVersion, replaceIds: [original.id], missions: [{ title: "Small recovery task", category: "CORE_CS", estimatedMinutes: 10 }] });
    const replacement = (await missions.listDay(today))[0]; await missions.complete({ id: replacement.id });
    const current = (await analytics.weekly()).current;
    expect(current).toMatchObject({ plannedMissions: 1, completedMissions: 1, mustDoPercentage: 100, xp: 50, focusMilliseconds: 15_000 });
    expect((await day()).completedMissions.map(item => item.title)).toEqual(["Small recovery task"]);
  });
  it("uses weighted weekly mission ratios, not averages of day percentages", async () => {
    const a = await mission({ dateKey: "2026-10-28" });
    await mission({ dateKey: "2026-10-28" });
    const c = await mission({ dateKey: "2026-10-29" });
    const optional = await mission({ dateKey: "2026-10-29", priority: "OPTIONAL" });
    await missions.complete({ id: a.id }); await missions.complete({ id: c.id }); await missions.complete({ id: optional.id });
    expect((await analytics.weekly()).current).toMatchObject({ mustDoCompleted: 2, mustDoTotal: 3, mustDoPercentage: 67, optionalCompleted: 1, optionalTotal: 1, optionalPercentage: 100, completedMissions: 3 });
  });
  it("keeps today provisional, excludes future completed records, but includes scheduled plans", async () => {
    const item = await mission({ dateKey: "2026-10-31" }); await missions.complete({ id: item.id });
    const week = await analytics.weekly(), future = week.days.find(day => day.dateKey === "2026-10-31")!;
    expect(week.days.find(day => day.dateKey === today)).toMatchObject({ classification: "In progress", finalTier: null });
    expect(future).toMatchObject({ classification: "Scheduled", xp: 0, intensity: 0, completedMissions: [], progress: { overallTotal: 1, overallCompleted: 0 } });
    expect(week.current.consistency).toMatchObject({ finalized: 4, lost: 4, saved: 0 });
    expect(week.streak.current).toBe(0);
    expect((await analytics.weekly("2026-11-04"))).toMatchObject({ future: true, current: { xp: 0, completedSessions: 0, consistency: { lost: 0, finalized: 0 } } });
  });
  it("does not infer work from planned duration, elapsed wall time, pause or ongoing unacknowledged time", async () => {
    const item = await mission({ estimatedMinutes: 480 }); let session = await start(item.id);
    const before = await db.focusSession.findUniqueOrThrow({ where: { id: session.id } });
    advance(60_000);
    expect((await analytics.weekly()).current).toMatchObject({ focusMilliseconds: 0, averageSessionMilliseconds: null, workSessionCount: 0 });
    expect(await db.focusSession.findUniqueOrThrow({ where: { id: session.id } })).toEqual(before);
    session = await focus.pause(context(session));
    expect((await analytics.weekly()).current.focusMilliseconds).toBe(60_000);
    advance(60 * 60_000);
    expect((await analytics.weekly()).current.focusMilliseconds).toBe(60_000);
    expect(await db.xpTransaction.count()).toBe(0);
  });
  it("excludes breaks, counts genuinely completed sessions, and keeps mission completion separate", async () => {
    const item = await mission(); let session = await start(item.id, { workMinutes: 1, breakMinutes: 1 });
    for (let interval = 0; interval < 3; interval++) {
      advance(60_000); session = await focus.checkpoint(context(session));
      if (interval < 2) session = await focus.next(context(session));
    }
    const current = (await analytics.weekly()).current;
    expect(current).toMatchObject({ focusMilliseconds: 120_000, completedSessions: 1, averageSessionMilliseconds: 120_000, completedMissions: 0, xp: 0 });
    expect(await db.focusInterval.count({ where: { kind: "BREAK" } })).toBe(1);
  });
  it("attributes acknowledged work crossing Kolkata midnight to both correct dates", async () => {
    const item = await mission({ dateKey: "2026-10-29" });
    now = new Date("2026-10-29T18:29:45Z"); const session = await start(item.id);
    advance(30_000); await focus.checkpoint(context(session));
    expect(await day("2026-10-29")).toMatchObject({ focusMilliseconds: 15_000 });
    expect(await day(today)).toMatchObject({ focusMilliseconds: 15_000 });
    const current = (await analytics.weekly()).current;
    expect(current).toMatchObject({ focusMilliseconds: 30_000, workSessionCount: 1, averageSessionMilliseconds: 30_000 });
  });
  it("averages distinct sessions using only each week's work portion, including partial/ongoing work", async () => {
    const item = await mission({ dateKey: "2026-10-25" });
    now = new Date("2026-10-25T18:29:30Z"); let session = await start(item.id);
    advance(90_000); session = await focus.checkpoint(context(session)); await focus.end(context(session));
    now = new Date("2026-10-28T10:00:00Z"); session = await start(item.id);
    advance(120_000); await focus.checkpoint(context(session));
    now = new Date("2026-10-30T10:00:00Z");
    const result = await analytics.weekly();
    expect(result.current).toMatchObject({ focusMilliseconds: 180_000, workSessionCount: 2, averageSessionMilliseconds: 90_000, completedSessions: 0 });
    expect(result.previous).toMatchObject({ focusMilliseconds: 30_000, workSessionCount: 1, averageSessionMilliseconds: 30_000 });
  });
  it("sums fractional slices before rounding rather than rounding each heartbeat", async () => {
    const item = await mission(); let session = await start(item.id);
    advance(500); session = await focus.checkpoint(context(session)); advance(500); await focus.checkpoint(context(session));
    expect((await analytics.weekly()).current).toMatchObject({ focusMilliseconds: 1000, averageSessionMilliseconds: 1000 });
  });
  it("attributes category time through the mission link even after a category edit", async () => {
    const item = await mission(); let session = await start(item.id);
    advance(60_000); session = await focus.checkpoint(context(session)); await focus.end(context(session));
    await missions.update({ id: item.id, title: item.title, category: "CORE_CS", priority: item.priority, dateKey: item.dateKey, estimatedMinutes: item.estimatedMinutes });
    const current = (await analytics.weekly()).current;
    expect(current.categories.find(item => item.category === "CORE_CS")?.milliseconds).toBe(60_000);
    expect(current.categories.find(item => item.category === "DSA")?.milliseconds).toBe(0);
  });
  it("groups explicit distractions by type and their Kolkata capture dates without reading Shield", async () => {
    const item = await mission(); now = new Date("2026-10-29T18:29:50Z");
    let session = await start(item.id); advance(5000); session = await focus.pause(context(session));
    await distractions.create({ focus: context(session), requestId: randomUUID(), type: "PHONE" });
    advance(10_000);
    await distractions.create({ focus: context(session), requestId: randomUUID(), type: "YOUTUBE" });
    await distractions.create({ focus: context(session), requestId: randomUUID(), type: "PHONE" });
    const result = await analytics.weekly();
    expect(result.current.distractions).toBe(3);
    expect(result.current.distractionTypes.find(item => item.type === "PHONE")?.count).toBe(2);
    expect(result.current.distractionTypes.find(item => item.type === "YOUTUBE")?.count).toBe(1);
    expect(result.days.find(item => item.dateKey === "2026-10-29")?.distractions).toBe(1);
    expect(result.days.find(item => item.dateKey === today)?.distractions).toBe(2);
    await db.appSettings.update({ where: { id: 1 }, data: { focusShield: { invalid: "analytics must not read this" } } });
    expect((await analytics.weekly()).current.distractions).toBe(3);
  });
  it("calculates the existing current streak independently of the historical week being viewed", async () => {
    for (const dateKey of ["2026-10-28", "2026-10-29", "2026-11-01"]) { const item = await mission({ dateKey }); await missions.complete({ id: item.id }); }
    expect((await analytics.weekly("2026-01-01")).streak.current).toBe(2);
    expect((await analytics.weekly()).streak.current).toBe(2);
  });
  it("exposes actual previous-week totals and preserves the no-data distinction", async () => {
    const previousMission = await mission({ dateKey: "2026-10-23" }); await missions.complete({ id: previousMission.id });
    expect((await analytics.weekly()).previous).toMatchObject({ hasActivity: true, xp: 100, completedMissions: 1 });
    expect((await analytics.weekly("2026-10-19")).previous).toMatchObject({ hasActivity: false, averageSessionMilliseconds: null });
    expect((await analytics.heatmap("2026-08-01")).days).toHaveLength(91);
    await expect(analytics.heatmap("invalid")).rejects.toThrow();
    await expect(analytics.weekly("2026-02-30")).rejects.toThrow();
  });
});
