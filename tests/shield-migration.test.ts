import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it, vi } from "vitest";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
const fixture = temporaryDatabase();
afterAll(() => fixture.close());

it("preserves every populated 2C table across repeat Focus Shield upgrades", async () => {
  const legacy = join(fixture.directory, "checkpoint-2c"); mkdirSync(legacy);
  for (const name of ["20261026164115_foundation", "20261026171121_daily_missions", "20261026180328_progression_and_targets", "20261028064605_focus_sessions", "20261028101945_distractions_and_parking_lot", "20261028140000_recovery_and_daily_reviews", "migration_lock.toml"]) cpSync(join(fixture.root, "prisma/migrations", name), join(legacy, name), { recursive: true });
  const config = join(fixture.directory, "legacy.config.ts");
  writeFileSync(config, `export default ${JSON.stringify({ schema: join(fixture.root, "prisma/schema.prisma"), migrations: { path: legacy }, datasource: { url: fixture.url } })};`);
  fixture.migrate(config);
  const { db } = fixture;
  await db.appSettings.update({ select: { id: true }, where: { id: 1 }, data: { focusTemplate: { workMinutes: 30, breakMinutes: 5 }, studyTimezone: "UTC" } });
  const mission = await db.mission.create({ select: { id: true, title: true, dateKey: true }, data: { title: "Original completed mission", category: "DSA", dateKey: "2026-10-28", priority: "MUST_DO", estimatedMinutes: 20, status: "COMPLETED", completedAt: new Date("2026-10-28T09:00:00Z") } });
  const credit = await db.xpTransaction.create({ data: { sourceId: mission.id, amount: 100, category: "DSA", dateKey: mission.dateKey, kind: "AWARD", sequence: 1, reason: "Original award" } });
  await db.mission.update({ select: { id: true }, where: { id: mission.id }, data: { activeXpTransactionId: credit.id, rewardSequence: 1 } });
  await db.placementTarget.create({ data: { company: "Original employer", role: "Engineer", isActive: true, stages: { create: { name: "Coding", position: 1, status: "IN_PROGRESS" } } } });
  const session = await db.focusSession.create({ data: { missionId: mission.id, missionTitle: mission.title, plannedWorkSeconds: 120, plannedBreakSeconds: 60, configurationSnapshot: [{ kind: "WORK", seconds: 60 }, { kind: "BREAK", seconds: 60 }, { kind: "WORK", seconds: 60 }], intervalElapsedMilliseconds: 5000, revision: 1, ownerId: "123e4567-e89b-42d3-a456-426614174000", pauseReason: "MANUAL" } });
  await db.focusInterval.create({ data: { sessionId: session.id, intervalIndex: 0, revision: 0, kind: "WORK", dateKey: "2026-10-28", startedAt: new Date("2026-10-28T10:00:00Z"), endedAt: new Date("2026-10-28T10:00:05Z"), activeMilliseconds: 5000 } });
  await db.distraction.create({ data: { focusSessionId: session.id, requestId: "123e4567-e89b-42d3-a456-426614174010", type: "PHONE", occurredAt: new Date("2026-10-28T10:00:05Z"), dateKey: "2026-10-28", note: "Preserved observation" } });
  await db.parkingLotItem.create({ data: { requestId: "123e4567-e89b-42d3-a456-426614174011", title: "Preserved thought", sourceFocusSessionId: session.id, reviewedAt: new Date("2026-10-28T10:01:00Z") } });
  const recovery = await db.recoveryPlan.create({ data: { dateKey: "2026-10-28", activatedAt: new Date("2026-10-28T11:00:00Z"), configurationSnapshot: { missions: [] } } });
  await db.mission.update({ select: { id: true }, where: { id: mission.id }, data: { recoveryPlanId: recovery.id } });
  await db.dailyReview.create({ data: { dateKey: "2026-10-28", wentWell: "Preserved reflection", biggestDistraction: "Noise", improvementTomorrow: "Start early", notes: "Original note" } });
  const tables = ["AppSettings", "Mission", "XpTransaction", "PlacementTarget", "PlacementStage", "FocusSession", "FocusInterval", "Distraction", "ParkingLotItem", "RecoveryPlan", "DailyReview"];
  const rows = new Map<string, { columns: string[]; data: unknown }>();
  for (const table of tables) {
    const columns = (await db.$queryRawUnsafe<{ name: string }[]>(`PRAGMA table_info("${table}")`)).map(column => column.name);
    rows.set(table, { columns, data: await db.$queryRawUnsafe(`SELECT * FROM "${table}" ORDER BY id`) });
  }
  fixture.migrate(); fixture.migrate();
  for (const [table, { columns, data }] of rows) expect(await db.$queryRawUnsafe(`SELECT ${columns.map(column => `"${column}"`).join(",")} FROM "${table}" ORDER BY id`)).toEqual(data);
  expect(await db.recoveryPlan.count()).toBe(1); expect(await db.dailyReview.count()).toBe(1);
  expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).focusShield).toBeNull();
  expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).shieldPairing).toBeNull();
  expect((await db.mission.findUniqueOrThrow({ where: { id: mission.id } })).droppedAt).toBeNull();
  expect(await db.$queryRawUnsafe('PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
  expect(await db.$queryRawUnsafe('PRAGMA foreign_key_check')).toEqual([]);
}, 60_000); // Three Prisma CLI launches plus populated upgrade checks on Windows.
