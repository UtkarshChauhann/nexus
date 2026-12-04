import { resolve } from "node:path";
import { verifyDatabase } from "./database-files";

try {
  if (process.argv.length !== 4 || process.argv[2] !== "--file" || !process.argv[3]) throw new Error("Usage: npm run db:verify -- --file <backup-path>");
  verifyDatabase(resolve(process.argv[3]));
  console.log("NEXUS tables, SQLite integrity and foreign keys verified. No records changed. Restore only with all NEXUS/SQLite processes stopped.");
} catch (error) {
  console.error(`Verification failed: ${error instanceof Error ? error.message : "Could not read this file."}`);
  process.exitCode = 1;
}
