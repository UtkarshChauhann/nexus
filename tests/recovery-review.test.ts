import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecoveryService } from "@/features/recovery/recovery-service";
import { DEFAULT_RECOVERY } from "@/features/recovery/recovery-schemas";
import { createReviewService } from "@/features/reviews/review-service";
import { createMissionService } from "@/features/missions/mission-service";
import { getMissionProgress } from "@/features/missions/mission-schemas";
import { createProgressionService } from "@/features/progression/xp-service";
import { createFocusService } from "@/features/focus/focus-service";
import { createDistractionService } from "@/features/distractions/distraction-service";
import { createParkingService } from "@/features/parking-lot/parking-service";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const fixture = temporaryDatabase();
const { db } = fixture;
const day = "2026-10-28";
let now = new Date("2026-10-28T10:00:00Z");
const clock = () => new Date(now);
const recovery = createRecoveryService(db, clock);
const reviews = createReviewService(db, clock);
const missions = createMissionService(db);
const progression = createProgressionService(db);
const focus = createFocusService(db, clock);
const ownerId = "123e4567-e89b-42d3-a456-426614174000";
const createMission = (extra = {}) => missions.create({ title: "Original mission", category: "DSA", dateKey: day, priority: "MUST_DO", estimatedMinutes: 20, ...extra });
const reviewInput = (extra = {}) => ({ dateKey: day, wentWell: "  One small win  ", biggestDistraction: "Phone", improvementTomorrow: "Start earlier", notes: "", ...extra });
async function activation(extra = {}) {
  const preview = await recovery.preview();
  return { dateKey: preview.dateKey, expectedVersion: preview.expectedVersion, replaceIds: [] as string[], missions: preview.defaults, ...extra };
}
beforeAll(() => { fixture.migrate(); vi.doMock("@/lib/prisma", () => ({ prisma: db })); });
beforeEach(async () => { now = new Date("2026-10-28T10:00:00Z"); await fixture.reset(); vi.clearAllMocks(); });
afterAll(() => fixture.close());

describe("explicit atomic recovery", () => {
  it("previews three editable defaults without writing any plan, mission, focus or XP", async () => {
    const preview = await recovery.preview();
    expect(preview.defaults).toEqual(DEFAULT_RECOVERY);
    expect(preview.defaults.reduce((sum, mission) => sum + mission.estimatedMinutes, 0)).toBe(50);
    expect(await db.recoveryPlan.count()).toBe(0); expect(await db.mission.count()).toBe(0);
    expect(await db.focusSession.count()).toBe(0); expect(await db.xpTransaction.count()).toBe(0);
  });
  it("activates ordinary pending Must-Do missions with a plan snapshot and no reward", async () => {
    const input = await activation(); input.missions[0] = { title: "Edited familiar problem", category: "PROJECTS", estimatedMinutes: 15 };
    const plan = await recovery.activate(input);
    expect(plan).toMatchObject({ dateKey: day, activatedAt: now });
    const records = await missions.listDay(day);
    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({ recoveryPlanId: plan.id, status: "PENDING", priority: "MUST_DO", actualMinutes: null });
    expect(records.some(record => record.title === "Edited familiar problem")).toBe(true);
    expect(await db.xpTransaction.count()).toBe(0); expect(await db.focusSession.count()).toBe(0);
  });
  it("deduplicates repeated activation and network retry even after midnight", async () => {
    const input = await activation(); const first = await recovery.activate(input);
    now = new Date("2026-10-28T18:30:01Z");
    expect((await recovery.activate(input)).id).toBe(first.id);
    expect(await db.recoveryPlan.count()).toBe(1); expect(await db.mission.count()).toBe(3);
  });
  it("serializes concurrent activation into exactly one plan", async () => {
    const input = await activation();
    const plans = await Promise.all(Array.from({ length: 6 }, () => recovery.activate(input)));
    expect(new Set(plans.map(plan => plan.id)).size).toBe(1); expect(await db.mission.count()).toBe(3);
  });
  it("enforces one activation across independent processes", async () => {
    const input = await activation();
    const code = `import { PrismaClient } from './src/generated/prisma/client.ts'; import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'; import { createRecoveryService } from './src/features/recovery/recovery-service.ts'; const db = new PrismaClient({adapter:new PrismaBetterSqlite3({url:process.env.RECOVERY_TEST_URL})}); try { await createRecoveryService(db,()=>new Date('2026-10-28T10:00:00Z')).activate(JSON.parse(process.env.RECOVERY_TEST_INPUT)); } finally { await db.$disconnect(); }`;
    await Promise.all([1, 2].map(() => promisify(execFile)(process.execPath, ["--conditions=react-server", "--import", "tsx", "--input-type=module", "-e", code], { cwd: fixture.root, env: { ...process.env, RECOVERY_TEST_URL: fixture.url, RECOVERY_TEST_INPUT: JSON.stringify(input) } })));
    expect(await db.recoveryPlan.count()).toBe(1); expect(await db.mission.count()).toBe(3);
  });
  it("rolls back plan, dropped flags and earlier inserts on a later insert failure", async () => {
    const original = await createMission();
    const input = await activation({ replaceIds: [original.id] });
    await db.$executeRawUnsafe(`CREATE TRIGGER recovery_failure BEFORE INSERT ON Mission WHEN NEW.category = 'CORE_CS' BEGIN SELECT RAISE(ABORT, 'controlled failure'); END`);
    try { await expect(recovery.activate(input)).rejects.toThrow(); } finally { await db.$executeRawUnsafe("DROP TRIGGER recovery_failure"); }
    expect(await db.recoveryPlan.count()).toBe(0); expect(await db.mission.count()).toBe(1);
    expect(await db.mission.findUnique({ where: { id: original.id } })).toEqual(original);
    await recovery.activate(input); expect(await missions.listDay(day)).toHaveLength(3);
  });
  it("preserves completed records, their timestamps and original XP exactly", async () => {
    const complete = await missions.complete({ id: (await createMission()).id });
    const pending = await createMission({ title: "Replace this only" });
    const beforeXp = await db.xpTransaction.findMany();
    await recovery.activate(await activation({ replaceIds: [pending.id], missions: DEFAULT_RECOVERY.slice(0, 2) }));
    expect(await db.mission.findUnique({ where: { id: complete.id } })).toEqual(complete);
    expect(await db.xpTransaction.findMany()).toEqual(beforeXp);
    expect((await progression.summary(day)).todayXP).toBe(100);
  });
  it("rejects replacing completed missions even with a current preview", async () => {
    const completed = await missions.complete({ id: (await createMission()).id });
    await expect(recovery.activate(await activation({ replaceIds: [completed.id], missions: DEFAULT_RECOVERY.slice(0, 1) }))).rejects.toThrow("Only pending");
    expect(await db.recoveryPlan.count()).toBe(0);
  });
  it("requires explicit selection and cannot silently clear a full day", async () => {
    for (let index = 0; index < 3; index++) await createMission();
    await expect(recovery.activate(await activation())).rejects.toThrow("capacity");
    expect(await db.mission.count()).toBe(3); expect(await db.mission.count({ where: { droppedAt: { not: null } } })).toBe(0);
  });
  it("allows only one additional mission when two Must-Do slots are completed", async () => {
    for (let index = 0; index < 2; index++) await missions.complete({ id: (await createMission()).id });
    await expect(recovery.activate(await activation({ missions: DEFAULT_RECOVERY.slice(0, 2) }))).rejects.toThrow("capacity");
    await recovery.activate(await activation({ missions: DEFAULT_RECOVERY.slice(0, 1) }));
    expect((await missions.listDay(day)).length).toBe(3);
  });
  it("never adds Must-Do missions when all three are completed", async () => {
    for (let index = 0; index < 3; index++) await missions.complete({ id: (await createMission()).id });
    await expect(recovery.activate(await activation({ missions: DEFAULT_RECOVERY.slice(0, 1) }))).rejects.toThrow("capacity");
    expect(await db.recoveryPlan.count()).toBe(0); expect((await progression.summary(day)).todayXP).toBe(300);
  });
  it("excludes dropped missions from day, week, progress and future capacity checks", async () => {
    const original = await createMission();
    const plan = await recovery.activate(await activation({ replaceIds: [original.id], missions: DEFAULT_RECOVERY.slice(0, 1) }));
    const dropped = await db.mission.findUniqueOrThrow({ where: { id: original.id } });
    expect(dropped).toMatchObject({ dateKey: day, droppedAt: now, status: "PENDING", deletedAt: null, replacedByRecoveryId: plan.id });
    expect(getMissionProgress(await db.mission.findMany()).overallTotal).toBe(1);
    expect(await missions.listRange(day, day)).toHaveLength(1);
    await createMission(); await createMission();
    await expect(createMission()).rejects.toThrow("already has 3");
    for (const operation of [() => missions.complete({ id: original.id }), () => missions.reopen({ id: original.id }), () => missions.reschedule({ id: original.id, dateKey: "2026-10-29" })]) await expect(operation()).rejects.toThrow("no longer available");
    expect((await recovery.get(day))?.replacedMissions[0].id).toBe(original.id);
  });
  it("does not treat Optional replacements as extra Must-Do capacity", async () => {
    for (let index = 0; index < 3; index++) await createMission();
    const optional = await createMission({ priority: "OPTIONAL" });
    await expect(recovery.activate(await activation({ replaceIds: [optional.id], missions: DEFAULT_RECOVERY.slice(0, 1) }))).rejects.toThrow("capacity");
  });
  it("rejects a changed preview after another tab completes, edits or adds a mission", async () => {
    const original = await createMission(); const input = await activation({ replaceIds: [original.id] });
    await missions.complete({ id: original.id });
    await expect(recovery.activate(input)).rejects.toThrow("board changed");
    const fresh = await activation({ missions: DEFAULT_RECOVERY.slice(0, 1) });
    await createMission(); await expect(recovery.activate(fresh)).rejects.toThrow("board changed");
  });
  it("blocks an open or paused focus mission, then allows replacement after ending", async () => {
    const mission = await createMission(); const opened = await focus.start({ missionId: mission.id });
    const input = await activation({ replaceIds: [mission.id] });
    await expect(recovery.activate(input)).rejects.toThrow("open Focus");
    let session = await focus.recover({ id: opened.session.id, ownerId });
    now = new Date(now.getTime() + 5000); session = await focus.pause({ id: session.id, ownerId, revision: session.revision });
    await expect(recovery.activate(input)).rejects.toThrow("open Focus");
    await focus.end({ id: session.id, ownerId, revision: session.revision });
    const history = await db.focusSession.findMany(); const intervals = await db.focusInterval.findMany();
    await recovery.activate(input);
    expect(await db.focusSession.findMany()).toEqual(history); expect(await db.focusInterval.findMany()).toEqual(intervals);
    await expect(focus.start({ missionId: mission.id })).rejects.toThrow("pending mission");
    const next = (await missions.listDay(day))[0];
    expect((await focus.start({ missionId: next.id })).session.missionId).toBe(next.id);
  });
  it("does not touch existing distractions, parked thoughts, targets or historical dates", async () => {
    const past = await createMission({ dateKey: "2026-10-27" }); await missions.complete({ id: past.id });
    const original = await createMission(); let session = (await focus.start({ missionId: original.id })).session;
    session = await focus.recover({ id: session.id, ownerId }); now = new Date(now.getTime() + 5000);
    session = await focus.pause({ id: session.id, ownerId, revision: session.revision });
    await createDistractionService(db, clock).create({ focus: { id: session.id, ownerId, revision: session.revision }, requestId: randomUUID(), type: "PHONE" });
    await createParkingService(db, clock).create({ requestId: randomUUID(), title: "Think later" });
    await focus.end({ id: session.id, ownerId, revision: session.revision });
    const tables = ["XpTransaction", "FocusSession", "FocusInterval", "Distraction", "ParkingLotItem", "PlacementTarget", "PlacementStage", "AppSettings"];
    const rows = await Promise.all(tables.map(table => db.$queryRawUnsafe(`SELECT * FROM "${table}" ORDER BY id`)));
    await recovery.activate(await activation({ replaceIds: [original.id] }));
    for (const [index, table] of tables.entries()) expect(await db.$queryRawUnsafe(`SELECT * FROM "${table}" ORDER BY id`)).toEqual(rows[index]);
    expect(await missions.listDay("2026-10-27")).toHaveLength(1);
  });
  it("uses the existing category XP and streak rules only on ordinary completion", async () => {
    const previous = await createMission({ dateKey: "2026-10-27" }); await missions.complete({ id: previous.id });
    await recovery.activate(await activation());
    expect((await progression.summary(day)).todayXP).toBe(0);
    for (const mission of await missions.listDay(day)) await missions.complete({ id: mission.id });
    expect(await progression.summary(day)).toMatchObject({ todayXP: 200, totalXP: 300, performance: { label: "PRODUCTIVE DAY" }, streak: { current: 2 } });
  });
  it("uses validated persisted defaults and generic active-target context", async () => {
    await db.appSettings.update({ where: { id: 1 }, data: { recoveryDefaults: [{ title: "Practice SQL", category: "CORE_CS", estimatedMinutes: 15 }] } });
    await db.placementTarget.create({ data: { company: "Example", role: "Engineer", isActive: true } });
    expect(await recovery.preview()).toMatchObject({ defaults: [{ title: "Practice SQL", category: "CORE_CS", estimatedMinutes: 15 }], target: "Example · Engineer" });
    await db.appSettings.update({ where: { id: 1 }, data: { recoveryDefaults: [{ title: "Bad", category: "IBM", estimatedMinutes: -1 }] } });
    await expect(recovery.preview()).rejects.toThrow(); expect(await db.recoveryPlan.count()).toBe(0);
  });
  it("validates drafts, replacement identity, duplicate IDs and no empty activation", async () => {
    for (const missions of [[], Array(4).fill(DEFAULT_RECOVERY[0]), [{ ...DEFAULT_RECOVERY[0], title: " " }], [{ ...DEFAULT_RECOVERY[0], estimatedMinutes: 0 }], [{ ...DEFAULT_RECOVERY[0], category: "INVALID" }]]) await expect(recovery.activate(await activation({ missions }))).rejects.toThrow();
    const mission = await createMission();
    await expect(recovery.activate(await activation({ replaceIds: [mission.id, mission.id] }))).rejects.toThrow();
    await expect(recovery.activate(await activation({ replaceIds: ["cm123456789012345678901234"] }))).rejects.toThrow("Only pending");
  });
  it("rejects stale date previews at Kolkata midnight without moving any work", async () => {
    now = new Date("2026-10-28T18:29:59Z"); const input = await activation();
    now = new Date("2026-10-28T18:30:00Z");
    await expect(recovery.activate(input)).rejects.toThrow("date has changed");
    expect((await recovery.preview()).dateKey).toBe("2026-10-29"); expect(await db.mission.count()).toBe(0);
  });
});

describe("short persisted daily reviews", () => {
  it("creates a trimmed review and leaves all productivity records untouched", async () => {
    const result = await reviews.save(reviewInput());
    expect(result).toMatchObject({ dateKey: day, wentWell: "One small win", biggestDistraction: "Phone" });
    expect((await reviews.day(day)).review?.id).toBe(result.id);
    expect(await db.xpTransaction.count()).toBe(0); expect(await db.mission.count()).toBe(0);
  });
  it("makes identical review retries a no-op, including timestamps", async () => {
    const initial = await reviews.save(reviewInput());
    const retries = await Promise.all(Array.from({ length: 5 }, () => reviews.save(reviewInput())));
    for (const result of retries) expect(result).toEqual(initial);
    expect(await db.dailyReview.count()).toBe(1);
  });
  it("edits the same record and preserves the initial creation timestamp", async () => {
    const initial = await reviews.save(reviewInput());
    const edited = await reviews.save(reviewInput({ wentWell: "Worked steadily", biggestDistraction: "Noise", notes: "Short note" }));
    expect(edited).toMatchObject({ id: initial.id, createdAt: initial.createdAt, biggestDistraction: "Noise" });
    expect((await reviews.day(day)).review?.wentWell).toBe("Worked steadily"); expect(await db.dailyReview.count()).toBe(1);
  });
  it("serializes concurrent first saves into one editable review per date", async () => {
    const saved = await Promise.all(Array.from({ length: 6 }, (_, index) => reviews.save(reviewInput({ wentWell: `Reflection ${index}` }))));
    expect(new Set(saved.map(review => review.id)).size).toBe(1);
    expect(await db.dailyReview.count()).toBe(1);
    expect((await reviews.day(day)).review?.wentWell).toMatch(/^Reflection \d$/);
  });
  it("keeps the previous review intact on a failed edit and permits a safe retry", async () => {
    const before = await reviews.save(reviewInput());
    await db.$executeRawUnsafe(`CREATE TRIGGER review_failure BEFORE UPDATE ON DailyReview BEGIN SELECT RAISE(ABORT, 'controlled failure'); END`);
    try { await expect(reviews.save(reviewInput({ wentWell: "Retry me" }))).rejects.toThrow(); }
    finally { await db.$executeRawUnsafe("DROP TRIGGER review_failure"); }
    expect((await reviews.day(day)).review).toEqual(before);
    expect((await reviews.save(reviewInput({ wentWell: "Retry me" }))).id).toBe(before.id);
  });
  it("allows empty responses without fabricating a distraction", async () => {
    expect(await reviews.save({ dateKey: day })).toMatchObject({ wentWell: "", biggestDistraction: "", improvementTomorrow: "", notes: "" });
    expect(await db.distraction.count()).toBe(0); expect((await reviews.day(day)).suggestedDistraction).toBe("");
  });
  it.each([{ wentWell: "x".repeat(1001) }, { notes: "x".repeat(1001) }, { improvementTomorrow: "x".repeat(1001) }, { biggestDistraction: "x".repeat(201) }, { dateKey: "2026-02-30" }, { xp: 100 }])("rejects invalid review fields %j", async extra => {
    await expect(reviews.save(reviewInput(extra))).rejects.toThrow(); expect(await db.dailyReview.count()).toBe(0);
  });
  it("accepts current Kolkata date and older edits but rejects a future review", async () => {
    now = new Date("2026-10-28T18:29:59Z");
    await expect(reviews.save(reviewInput({ dateKey: "2026-10-29" }))).rejects.toThrow("previous study date");
    now = new Date("2026-10-28T18:30:00Z");
    await reviews.save(reviewInput({ dateKey: "2026-10-29" })); await reviews.save(reviewInput());
    expect(await reviews.recent()).toEqual([{ dateKey: "2026-10-29" }, { dateKey: day }]);
    await expect(reviews.day("2026-10-30")).rejects.toThrow();
  });
  it("derives objective totals from work slices, live missions and net ledger, excluding breaks and drops", async () => {
    const original = await createMission(); let session = (await focus.start({ missionId: original.id, template: { workMinutes: 1, breakMinutes: 1 } })).session;
    session = await focus.recover({ id: session.id, ownerId });
    for (let index = 0; index < 12; index++) { now = new Date(now.getTime() + 5000); session = await focus.checkpoint({ id: session.id, ownerId, revision: session.revision }); }
    session = await focus.next({ id: session.id, ownerId, revision: session.revision });
    now = new Date(now.getTime() + 5000); session = await focus.pause({ id: session.id, ownerId, revision: session.revision });
    await focus.end({ id: session.id, ownerId, revision: session.revision });
    // Persisted events are source data; suggestions never create records.
    for (const type of ["YOUTUBE", "PHONE", "PHONE"] as const) await db.distraction.create({ data: { focusSessionId: session.id, requestId: randomUUID(), type, occurredAt: now, dateKey: day } });
    await recovery.activate(await activation({ replaceIds: [original.id] }));
    const generated = await missions.listDay(day); await missions.complete({ id: generated.find(mission => mission.category === "DSA")!.id });
    const optional = await createMission({ priority: "OPTIONAL" }); await missions.complete({ id: optional.id }); await missions.reopen({ id: optional.id });
    const summary = await reviews.day(day);
    expect(summary).toMatchObject({ progress: { mustDoCompleted: 1, mustDoTotal: 3, optionalCompleted: 0, optionalTotal: 1 }, focusSeconds: 60, xp: 100, distractionCount: 3, suggestedDistraction: "Phone" });
    await reviews.save(reviewInput({ biggestDistraction: "Manual correction" }));
    expect((await reviews.day(day)).review?.biggestDistraction).toBe("Manual correction");
    expect(await db.distraction.count()).toBe(3);
  });
  it("splits summary time at the real study midnight rather than the mission date", async () => {
    now = new Date("2026-10-28T18:29:58Z"); const original = await createMission();
    let session = (await focus.start({ missionId: original.id })).session; session = await focus.recover({ id: session.id, ownerId });
    now = new Date("2026-10-28T18:30:03Z"); await focus.pause({ id: session.id, ownerId, revision: session.revision });
    expect((await reviews.day(day)).focusSeconds).toBe(2); expect((await reviews.day("2026-10-29")).focusSeconds).toBe(3);
  });
});
