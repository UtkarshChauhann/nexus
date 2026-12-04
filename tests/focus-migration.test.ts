import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it, vi } from "vitest";
import { temporaryDatabase } from "./database";

vi.mock("server-only", () => ({}));
const fixture = temporaryDatabase();
afterAll(() => fixture.close());

it("upgrades a populated Phase 1 database without changing missions, XP, targets, stages or settings", async () => {
  const migrationPath = join(fixture.directory, "phase-one-migrations");
  mkdirSync(migrationPath);
  for (const name of ["20261026164115_foundation", "20261026171121_daily_missions", "20261026180328_progression_and_targets", "migration_lock.toml"]) cpSync(join(fixture.root, "prisma/migrations", name), join(migrationPath, name), { recursive: true });
  const config = join(fixture.directory, "phase-one.config.ts");
  writeFileSync(config, `export default ${JSON.stringify({ schema: join(fixture.root, "prisma/schema.prisma"), migrations: { path: migrationPath }, datasource: { url: fixture.url } })};`);
  fixture.migrate(config);
  const { db } = fixture;
  await db.$executeRaw`UPDATE "AppSettings" SET "studyTimezone" = 'UTC' WHERE "id" = 1`;
  const mission = await db.mission.create({ select: { id: true, title: true, dateKey: true }, data: { title: "Preserved placement preparation", category: "DSA", dateKey: "2026-10-28", priority: "MUST_DO", estimatedMinutes: 20, status: "COMPLETED", completedAt: new Date("2026-10-28T09:00:00Z"), notes: "Original notes" } });
  const credit = await db.xpTransaction.create({ data: { sourceId: mission.id, amount: 100, category: "DSA", dateKey: mission.dateKey, kind: "AWARD", sequence: 1, reason: "Original mission credit" } });
  await db.mission.update({ select: { id: true }, where: { id: mission.id }, data: { activeXpTransactionId: credit.id, rewardSequence: 1 } });
  await db.placementTarget.create({ data: { company: "Preserved employer", role: "Engineer", isActive: true, notes: "Original target notes", stages: { create: { name: "Technical interview", position: 1, status: "IN_PROGRESS" } } } });
  const tables = ["AppSettings", "Mission", "XpTransaction", "PlacementTarget", "PlacementStage"];
  const originals = new Map<string, { columns: string[]; rows: unknown }>();
  for (const table of tables) {
    const columns = (await db.$queryRawUnsafe<{ name: string }[]>(`PRAGMA table_info("${table}")`)).map(column => column.name);
    originals.set(table, { columns, rows: await db.$queryRawUnsafe(`SELECT * FROM "${table}" ORDER BY id`) });
  }
  fixture.migrate(); fixture.migrate();
  for (const [table, { columns, rows }] of originals) expect(await db.$queryRawUnsafe(`SELECT ${columns.map(column => `"${column}"`).join(",")} FROM "${table}" ORDER BY id`)).toEqual(rows);
  expect(await db.focusSession.count()).toBe(0); expect(await db.focusInterval.count()).toBe(0);
  expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).focusTemplate).toBeNull();
}, 60_000); // Three Prisma CLI launches plus populated upgrade checks on Windows.
