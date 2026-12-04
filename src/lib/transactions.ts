import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

/** Take SQLite's write lock before eligibility, capacity, or open-session reads. */
export function withWriteTransaction<T>(db: PrismaClient, operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  return db.$transaction(async tx => {
    await tx.$executeRaw`UPDATE "AppSettings" SET "id" = "id" WHERE 0`;
    return operation(tx);
  }, { maxWait: 15_000, timeout: 15_000 });
}
