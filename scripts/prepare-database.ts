import "dotenv/config";
import { prisma } from "../src/lib/prisma";

// Prisma 7's native migration engine can fail on a missing SQLite file on Windows.
// Let the configured adapter open/create it first; schema changes still use migrations.
try {
  await prisma.$queryRaw`SELECT 1`;
  console.log("Local SQLite file is ready for tracked migrations. No activity data written.");
} finally {
  await prisma.$disconnect();
}
