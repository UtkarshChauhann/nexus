-- CreateTable
CREATE TABLE "XpTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'MISSION_COMPLETION',
    "sourceId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversalOfId" TEXT,
    CONSTRAINT "XpTransaction_sign_check" CHECK (
      ("kind" = 'AWARD' AND "amount" >= 0 AND "reversalOfId" IS NULL) OR
      ("kind" = 'REVERSAL' AND "amount" <= 0 AND "reversalOfId" IS NOT NULL)
    ),
    CONSTRAINT "XpTransaction_sequence_check" CHECK ("sequence" >= 1),
    CONSTRAINT "XpTransaction_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "XpTransaction" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "XpTransaction_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Mission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlacementTarget" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "expectedDate" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'PREPARING',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "templateKey" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

-- CreateTable
CREATE TABLE "PlacementStage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "placementTargetId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completedAt" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PlacementStage_placementTargetId_fkey" FOREIGN KEY ("placementTargetId") REFERENCES "PlacementTarget" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AppSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "studyTimezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "missionRewards" JSONB
);
INSERT INTO "new_AppSettings" ("id", "studyTimezone") SELECT "id", "studyTimezone" FROM "AppSettings";
DROP TABLE "AppSettings";
ALTER TABLE "new_AppSettings" RENAME TO "AppSettings";
CREATE TABLE "new_Mission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "estimatedMinutes" INTEGER NOT NULL,
    "actualMinutes" INTEGER,
    "completedAt" DATETIME,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "rewardSequence" INTEGER NOT NULL DEFAULT 0,
    "activeXpTransactionId" TEXT,
    CONSTRAINT "Mission_activeXpTransactionId_fkey" FOREIGN KEY ("activeXpTransactionId") REFERENCES "XpTransaction" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Mission" ("actualMinutes", "category", "completedAt", "createdAt", "dateKey", "deletedAt", "description", "estimatedMinutes", "id", "notes", "priority", "status", "title", "updatedAt") SELECT "actualMinutes", "category", "completedAt", "createdAt", "dateKey", "deletedAt", "description", "estimatedMinutes", "id", "notes", "priority", "status", "title", "updatedAt" FROM "Mission";
DROP TABLE "Mission";
ALTER TABLE "new_Mission" RENAME TO "Mission";
CREATE UNIQUE INDEX "Mission_activeXpTransactionId_key" ON "Mission"("activeXpTransactionId");
CREATE INDEX "Mission_dateKey_deletedAt_priority_idx" ON "Mission"("dateKey", "deletedAt", "priority");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "XpTransaction_reversalOfId_key" ON "XpTransaction"("reversalOfId");

-- CreateIndex
CREATE INDEX "XpTransaction_dateKey_idx" ON "XpTransaction"("dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "XpTransaction_sourceType_sourceId_sequence_kind_key" ON "XpTransaction"("sourceType", "sourceId", "sequence", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementTarget_templateKey_key" ON "PlacementTarget"("templateKey");

-- CreateIndex
CREATE INDEX "PlacementTarget_deletedAt_isActive_idx" ON "PlacementTarget"("deletedAt", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementStage_placementTargetId_position_key" ON "PlacementStage"("placementTargetId", "position");

-- SQLite partial uniqueness is the cross-process backstop for the active target.
CREATE UNIQUE INDEX "PlacementTarget_single_active_idx"
ON "PlacementTarget"("isActive") WHERE "isActive" = 1 AND "deletedAt" IS NULL;

-- Real configuration only; no missions or targets are seeded.
UPDATE "AppSettings" SET "missionRewards" = '{"DSA":100,"CORE_CS":50,"DEVELOPMENT":50,"PROJECTS":50,"INTERVIEW":50,"SPOKEN_ENGLISH":50,"BEHAVIORAL_HR":50,"JOB_APPLICATIONS":25,"COLLEGE":25,"OTHER":25}' WHERE "missionRewards" IS NULL;
INSERT OR IGNORE INTO "AppSettings" ("id", "studyTimezone", "missionRewards") VALUES
(1, 'Asia/Kolkata', '{"DSA":100,"CORE_CS":50,"DEVELOPMENT":50,"PROJECTS":50,"INTERVIEW":50,"SPOKEN_ENGLISH":50,"BEHAVIORAL_HR":50,"JOB_APPLICATIONS":25,"COLLEGE":25,"OTHER":25}');

-- Backfill only real, non-deleted Checkpoint B completions, exactly once.
INSERT INTO "XpTransaction" ("id", "amount", "reason", "sourceType", "sourceId", "sequence", "kind", "category", "dateKey", "occurredAt")
SELECT 'xp_migration_' || "Mission"."id",
       COALESCE(json_extract((SELECT "missionRewards" FROM "AppSettings" WHERE "id" = 1), '$.' || "category"), 0),
       'Existing completed mission migrated to XP ledger', 'MISSION_COMPLETION', "Mission"."id", 1, 'AWARD', "category", "dateKey", COALESCE("completedAt", "updatedAt")
FROM "Mission" WHERE "status" = 'COMPLETED' AND "deletedAt" IS NULL;
UPDATE "Mission" SET "rewardSequence" = 1, "activeXpTransactionId" = 'xp_migration_' || "id"
WHERE "status" = 'COMPLETED' AND "deletedAt" IS NULL;
