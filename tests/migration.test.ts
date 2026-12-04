import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it, vi } from "vitest";
import { temporaryDatabase } from "./database";
import { createMissionService } from "@/features/missions/mission-service";
import { createProgressionService } from "@/features/progression/xp-service";

vi.mock("server-only", () => ({}));
const fixture = temporaryDatabase();
afterAll(() => fixture.close());

it("upgrades real Checkpoint B-shaped data without losing settings/missions or duplicating historic XP", async () => {
  const migrationPath = join(fixture.directory, "legacy-migrations");
  mkdirSync(migrationPath);
  for (const name of ["20261026164115_foundation", "20261026171121_daily_missions", "migration_lock.toml"]) {
    cpSync(join(fixture.root, "prisma/migrations", name), join(migrationPath, name), { recursive: true });
  }
  const config = join(fixture.directory, "legacy.config.ts");
  writeFileSync(config, `export default ${JSON.stringify({ schema: join(fixture.root, "prisma/schema.prisma"), migrations: { path: migrationPath }, datasource: { url: fixture.url } })};`);
  fixture.migrate(config);
  await fixture.db.$executeRaw`INSERT INTO "AppSettings" ("id", "studyTimezone") VALUES (1, 'UTC')`;
  const ids = ["cm123456789012345678901234", "cm223456789012345678901234", "cm323456789012345678901234"];
  for (let index = 0; index < ids.length; index++) {
    await fixture.db.$executeRaw`INSERT INTO "Mission" ("id", "title", "category", "dateKey", "priority", "status", "estimatedMinutes", "completedAt", "notes", "createdAt", "updatedAt", "deletedAt")
      VALUES (${ids[index]}, 'Preserved original mission', 'DSA', '2026-10-25', 'MUST_DO', ${index === 1 ? "PENDING" : "COMPLETED"}, 20,
      ${index === 1 ? null : "2026-10-25T10:00:00.000Z"}, 'Original notes', '2026-10-25T09:00:00.000Z', '2026-10-25T10:00:00.000Z', ${index === 2 ? "2026-10-25T11:00:00.000Z" : null})`;
  }
  fixture.migrate();
  fixture.migrate();
  expect(await fixture.db.appSettings.findUnique({ where: { id: 1 } })).toMatchObject({ studyTimezone: "UTC" });
  expect(await fixture.db.mission.count()).toBe(3);
  const completed = await fixture.db.mission.findUniqueOrThrow({ where: { id: ids[0] } });
  expect(completed).toMatchObject({ title: "Preserved original mission", notes: "Original notes", dateKey: "2026-10-25", rewardSequence: 1 });
  expect(completed.completedAt?.toISOString()).toBe("2026-10-25T10:00:00.000Z");
  expect(completed.createdAt.toISOString()).toBe("2026-10-25T09:00:00.000Z");
  expect(completed.updatedAt.toISOString()).toBe("2026-10-25T10:00:00.000Z");
  const service = createMissionService(fixture.db);
  await service.complete({ id: completed.id });
  expect(await fixture.db.xpTransaction.count()).toBe(1);
  expect((await createProgressionService(fixture.db).summary("2026-10-26"))).toMatchObject({ totalXP: 100, streak: { current: 1, longest: 1 } });
  await service.reopen({ id: completed.id });
  expect((await createProgressionService(fixture.db).summary("2026-10-26")).totalXP).toBe(0);
}, 60_000); // Three Prisma CLI launches plus populated upgrade checks on Windows.
