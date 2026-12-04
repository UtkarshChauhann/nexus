import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { backupDatabase, configuredDatabasePath, verifyDatabase } from "../scripts/database-files";
import { temporaryDatabase } from "./database";

const fixture = temporaryDatabase();
const source = join(fixture.directory, "test.db");
// Backups must be outside the source directory, in another disposable subdirectory.
const active = join(fixture.directory, "active"), backups = join(fixture.directory, "backups");
beforeAll(() => fixture.migrate());
afterAll(() => fixture.close());

it("creates consistent standalone WAL snapshots, never overwrites, and safely restores a disposable copy", async () => {
  mkdirSync(active); copyFileSync(source, join(active, "live.db"));
  const live = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${join(active, "live.db")}` }) });
  try {
    await live.$queryRawUnsafe("PRAGMA journal_mode=WAL");
    const mission = await live.mission.create({ data: { title: "Committed WAL study", category: "DSA", dateKey: "2026-11-02", priority: "MUST_DO", estimatedMinutes: 20 } });
    expect(existsSync(join(active, "live.db-wal"))).toBe(true);
    const first = await backupDatabase(join(active, "live.db"), backups);
    const bytes = readFileSync(first);
    const second = await backupDatabase(join(active, "live.db"), backups);
    expect(first).not.toBe(second); expect(readFileSync(first)).toEqual(bytes);
    expect(() => verifyDatabase(first)).not.toThrow();
    expect(readdirSync(backups).some(name => /-(wal|shm|journal)$/.test(name))).toBe(false);
    // Restore only into a NEW disposable path, never the active personal database.
    const restored = join(fixture.directory, "restored.db"); copyFileSync(first, restored);
    const client = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${restored}` }) });
    try { expect(await client.mission.findUniqueOrThrow({ where: { id: mission.id } })).toEqual(mission); }
    finally { await client.$disconnect(); }
    verifyDatabase(restored);
    expect(await live.mission.count()).toBe(1);
  } finally { await live.$disconnect(); }
});

it("refuses missing, corrupt, non-NEXUS, memory, network and unsafe output paths without changing source", async () => {
  for (const url of [undefined, "file:", "file::memory:", "https://host/db", "file://server/share.db", "file:test.db?mode=rw"]) expect(() => configuredDatabasePath(url)).toThrow();
  expect(() => configuredDatabasePath("file:./missing-nexus-file.db")).toThrow();
  const corrupt = join(fixture.directory, "corrupt.db"); writeFileSync(corrupt, "not SQLite");
  const original = readFileSync(corrupt);
  await expect(backupDatabase(corrupt, backups)).rejects.toThrow(); expect(readFileSync(corrupt)).toEqual(original);
  await expect(backupDatabase(source, fixture.directory)).rejects.toThrow("outside");
  expect(() => verifyDatabase(corrupt)).toThrow();
  expect(() => verifyDatabase(fixture.directory)).toThrow("regular file");
});

it("runs the real backup CLI against a disposable configured database and fails clearly for a missing file", () => {
  const cli = join(fixture.root, "scripts/backup-database.ts");
  const loader = pathToFileURL(join(fixture.root, "node_modules/tsx/dist/loader.mjs")).href;
  const output = execFileSync(process.execPath, ["--import", loader, cli], { cwd: fixture.directory, env: { ...process.env, DATABASE_URL: `file:${join(active, "live.db")}` }, encoding: "utf8" });
  expect(output).toContain("Verified consistent NEXUS backup created:");
  const path = join(backups, readdirSync(backups).filter(name => name.endsWith(".db"))[0]); verifyDatabase(path);
  expect(() => execFileSync(process.execPath, ["--import", loader, cli], { cwd: fixture.directory, env: { ...process.env, DATABASE_URL: "file:missing.db" }, stdio: "pipe" })).toThrow();
});
