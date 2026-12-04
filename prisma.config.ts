import "dotenv/config";
import { resolve } from "node:path";
import { defineConfig, env } from "prisma/config";

// Prisma CLI resolves SQLite paths from the schema directory; the adapter uses cwd.
// Normalize the CLI URL so both use the project-root-relative path from .env.
const databaseUrl = env("DATABASE_URL");
if (!databaseUrl.startsWith("file:")) {
  throw new Error("NEXUS requires a local SQLite file: DATABASE_URL.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: `file:${resolve(databaseUrl.slice(5)).replaceAll("\\", "/")}` },
});
