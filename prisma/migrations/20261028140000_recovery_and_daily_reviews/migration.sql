-- Additive upgrade: retain old tables, timestamps, constraints and ledger entries.
CREATE TABLE "RecoveryPlan" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "activatedAt" DATETIME NOT NULL,
  "configurationSnapshot" JSONB NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "RecoveryPlan_dateKey_key" ON "RecoveryPlan"("dateKey");
ALTER TABLE "AppSettings" ADD COLUMN "recoveryDefaults" JSONB;
ALTER TABLE "Mission" ADD COLUMN "droppedAt" DATETIME;
ALTER TABLE "Mission" ADD COLUMN "recoveryPlanId" TEXT REFERENCES "RecoveryPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Mission" ADD COLUMN "replacedByRecoveryId" TEXT REFERENCES "RecoveryPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Mission_dateKey_deletedAt_droppedAt_priority_idx" ON "Mission"("dateKey", "deletedAt", "droppedAt", "priority");
CREATE INDEX "Mission_recoveryPlanId_idx" ON "Mission"("recoveryPlanId");
CREATE INDEX "Mission_replacedByRecoveryId_idx" ON "Mission"("replacedByRecoveryId");
CREATE TABLE "DailyReview" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dateKey" TEXT NOT NULL,
  "wentWell" TEXT NOT NULL,
  "biggestDistraction" TEXT NOT NULL,
  "improvementTomorrow" TEXT NOT NULL,
  "notes" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "DailyReview_dateKey_key" ON "DailyReview"("dateKey");
