-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN "focusTemplate" JSONB;

-- CreateTable
CREATE TABLE "FocusSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "missionId" TEXT NOT NULL,
    "missionTitle" TEXT NOT NULL,
    "missionDescription" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PAUSED',
    "openSlot" INTEGER DEFAULT 1,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "plannedWorkSeconds" INTEGER NOT NULL,
    "plannedBreakSeconds" INTEGER NOT NULL,
    "currentIntervalIndex" INTEGER NOT NULL DEFAULT 0,
    "intervalElapsedMilliseconds" INTEGER NOT NULL DEFAULT 0,
    "configurationSnapshot" JSONB NOT NULL,
    "ownerId" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "checkpointAt" DATETIME,
    "pauseReason" TEXT DEFAULT 'NEW',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FocusSession_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FocusSession_open_state_check" CHECK (
      ("status" IN ('RUNNING', 'PAUSED', 'READY') AND "openSlot" = 1 AND "endedAt" IS NULL) OR
      ("status" IN ('COMPLETED', 'ENDED_EARLY', 'INTERRUPTED') AND "openSlot" IS NULL AND "endedAt" IS NOT NULL)
    ),
    CONSTRAINT "FocusSession_timer_check" CHECK (
      "currentIntervalIndex" BETWEEN 0 AND 2 AND "intervalElapsedMilliseconds" >= 0 AND "revision" >= 0 AND
      "plannedWorkSeconds" BETWEEN 120 AND 10800 AND "plannedBreakSeconds" BETWEEN 60 AND 1800
    )
);

-- CreateTable
CREATE TABLE "FocusInterval" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "intervalIndex" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "endedAt" DATETIME NOT NULL,
    "activeMilliseconds" INTEGER NOT NULL,
    CONSTRAINT "FocusInterval_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "FocusSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FocusInterval_duration_check" CHECK ("activeMilliseconds" > 0 AND "activeMilliseconds" <= 12000),
    CONSTRAINT "FocusInterval_kind_check" CHECK ("kind" IN ('WORK', 'BREAK') AND "intervalIndex" BETWEEN 0 AND 2)
);

-- CreateIndex
CREATE UNIQUE INDEX "FocusSession_openSlot_key" ON "FocusSession"("openSlot");

-- CreateIndex
CREATE INDEX "FocusSession_missionId_startedAt_idx" ON "FocusSession"("missionId", "startedAt");

-- CreateIndex
CREATE INDEX "FocusInterval_dateKey_kind_idx" ON "FocusInterval"("dateKey", "kind");

-- CreateIndex
CREATE INDEX "FocusInterval_sessionId_intervalIndex_idx" ON "FocusInterval"("sessionId", "intervalIndex");

-- CreateIndex
CREATE UNIQUE INDEX "FocusInterval_sessionId_revision_dateKey_key" ON "FocusInterval"("sessionId", "revision", "dateKey");
