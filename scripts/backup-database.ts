import "dotenv/config";
import { resolve } from "node:path";
import { backupDatabase, configuredDatabasePath } from "./database-files";

try {
  if (process.argv.length > 2) throw new Error("Usage: npm run db:backup (uses DATABASE_URL from your environment or .env).");
  const path = await backupDatabase(configuredDatabasePath(process.env.DATABASE_URL), resolve("backups"));
  console.log(`Verified consistent NEXUS backup created: ${path}`);
} catch (error) {
  console.error(`Backup failed: ${error instanceof Error ? error.message : "Could not access the database."}`);
  process.exitCode = 1;
}
