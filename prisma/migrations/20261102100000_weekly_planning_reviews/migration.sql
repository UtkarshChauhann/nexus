-- Additive upgrade: preserve all missions, rewards, recovery and focus history.
ALTER TABLE "Mission" ADD COLUMN "replacementRequestId" TEXT;
ALTER TABLE "Mission" ADD COLUMN "replacedByMissionId" TEXT REFERENCES "Mission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "Mission_replacementRequestId_key" ON "Mission"("replacementRequestId");
CREATE UNIQUE INDEX "Mission_replacedByMissionId_key" ON "Mission"("replacedByMissionId");

CREATE TABLE "WeeklyReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "weekStartDateKey" TEXT NOT NULL,
    "worked" TEXT NOT NULL DEFAULT '',
    "didNotWork" TEXT NOT NULL DEFAULT '',
    "biggestObstacle" TEXT NOT NULL DEFAULT '',
    "nextWeekChange" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WeeklyReview_monday_check" CHECK (
      strftime('%w', "weekStartDateKey") IS NOT NULL AND
      strftime('%w', "weekStartDateKey") = '1' AND date("weekStartDateKey") = "weekStartDateKey"
    )
);
CREATE UNIQUE INDEX "WeeklyReview_weekStartDateKey_key" ON "WeeklyReview"("weekStartDateKey");
