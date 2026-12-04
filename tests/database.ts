import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { DEFAULT_REWARDS } from "@/features/progression/xp-policy";
import { DEFAULT_RECOVERY } from "@/features/recovery/recovery-schemas";

export function temporaryDatabase() {
  const directory = mkdtempSync(join(tmpdir(), "nexus-phase-one-"));
  const path = join(directory, "test.db");
  const url = `file:${path.replaceAll("\\", "/")}`;
  const root = fileURLToPath(new URL("../", import.meta.url));
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  writeFileSync(path, "");
  function migrate(config?: string) {
    execFileSync(process.execPath, [join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy", ...(config ? ["--config", config] : [])], { cwd: root, env: { ...process.env, DATABASE_URL: url }, stdio: "pipe", timeout: 30_000 });
  }
  return {
    db, url, root, directory, migrate,
    async reset() {
      await db.distraction.deleteMany();
      await db.parkingLotItem.deleteMany();
      await db.focusInterval.deleteMany();
      await db.focusSession.deleteMany();
      await db.mission.updateMany({ data: { activeXpTransactionId: null, replacedByMissionId: null, replacementRequestId: null } });
      await db.xpTransaction.deleteMany();
      await db.mission.deleteMany();
      await db.recoveryPlan.deleteMany();
      await db.dailyReview.deleteMany();
      await db.weeklyReview.deleteMany();
      await db.placementStage.deleteMany();
      await db.placementTarget.deleteMany();
      await db.appSettings.update({ where: { id: 1 }, data: { missionRewards: DEFAULT_REWARDS, focusTemplate: { workMinutes: 20, breakMinutes: 5 }, recoveryDefaults: DEFAULT_RECOVERY, focusShield: Prisma.DbNull, shieldPairing: Prisma.DbNull, shieldReceipt: Prisma.DbNull } });
    },
    async close() {
      await db.$disconnect();
      const target = resolve(directory);
      if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("nexus-phase-one-")) throw new Error("Unsafe test cleanup target.");
      rmSync(target, { recursive: true, force: true });
    },
  };
}
