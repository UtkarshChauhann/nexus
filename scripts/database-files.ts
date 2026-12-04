import { createRequire } from "node:module";
import { closeSync, mkdirSync, openSync, realpathSync, statSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

// Reuse the SQLite driver already required by Prisma's adapter; no new dependency.
const require = createRequire(import.meta.url);
type Sqlite = {
  pragma(sql: string): unknown;
  prepare(sql: string): { all(): Record<string, unknown>[] };
  backup(path: string): Promise<unknown>;
  close(): void;
};
const Database = require(require.resolve("better-sqlite3", { paths: [dirname(require.resolve("@prisma/adapter-better-sqlite3"))] })) as
  new (path: string, options: { readonly: boolean; fileMustExist: boolean }) => Sqlite;

export function configuredDatabasePath(url: string | undefined) {
  if (!url?.startsWith("file:") || !url.slice(5) || /[?#\0]/.test(url) || url.slice(5).includes(":memory:") || /^file:[/\\]{2}/.test(url)) {
    throw new Error("DATABASE_URL must name an existing local SQLite file (file:relative/path.db or file:C:/path/db). Memory, network and query URLs are unsupported.");
  }
  return checkedFile(resolve(url.slice(5)));
}

function checkedFile(path: string) {
  const actual = realpathSync(path);
  if (!statSync(actual).isFile()) throw new Error("The database path must be a regular file.");
  return actual;
}

function validate(db: Sqlite) {
  const integrity = db.pragma("integrity_check") as { integrity_check: string }[];
  if (integrity.length !== 1 || integrity[0].integrity_check !== "ok") throw new Error("SQLite integrity check failed.");
  if ((db.pragma("foreign_key_check") as unknown[]).length) throw new Error("SQLite foreign key check failed.");
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name));
  for (const name of ["AppSettings", "Mission", "XpTransaction", "PlacementTarget", "PlacementStage", "FocusSession", "FocusInterval", "Distraction", "ParkingLotItem", "RecoveryPlan", "DailyReview", "WeeklyReview", "_prisma_migrations"]) {
    if (!tables.has(name)) throw new Error(`Not a current NEXUS database: missing ${name}.`);
  }
  if (db.prepare('SELECT id FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL').all().length) throw new Error("Database has an unfinished migration; resolve it before backing up/restoring.");
}

export function verifyDatabase(path: string) {
  const db = new Database(checkedFile(path), { readonly: true, fileMustExist: true });
  try { validate(db); } finally { db.close(); }
}

export async function backupDatabase(source: string, destinationDirectory: string) {
  const sourcePath = checkedFile(source);
  mkdirSync(destinationDirectory, { recursive: true, mode: 0o700 });
  const directory = realpathSync(destinationDirectory);
  if (dirname(sourcePath) === directory) throw new Error("Store backups outside the active database directory.");
  const destination = join(directory, `nexus-${new Date().toISOString().replaceAll(":", "-")}-${randomUUID()}.db`);
  const db = new Database(sourcePath, { readonly: true, fileMustExist: true });
  let reserved = false;
  try {
    validate(db);
    // Exclusive reservation prevents overwriting another file, even on collision.
    closeSync(openSync(destination, "wx", 0o600)); reserved = true;
    await db.backup(destination); // SQLite online backup reads committed WAL safely.
    const snapshot = new Database(destination, { readonly: false, fileMustExist: true });
    try { snapshot.pragma("journal_mode = DELETE"); validate(snapshot); } finally { snapshot.close(); }
    return destination;
  } catch (error) {
    if (reserved) for (const suffix of ["", "-wal", "-shm", "-journal"]) {
      try { unlinkSync(destination + suffix); } catch (cleanupError) { if ((cleanupError as NodeJS.ErrnoException).code !== "ENOENT") throw cleanupError; }
    }
    throw error;
  } finally { db.close(); }
}
