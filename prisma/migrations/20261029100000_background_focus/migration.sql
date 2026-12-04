-- Preserve the ledger while aligning its bounded slice constraint with the
-- two-minute background checkpoint policy. No session or activity is reset.
BEGIN IMMEDIATE;
CREATE TABLE "new_FocusInterval" (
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
    CONSTRAINT "FocusInterval_duration_check" CHECK ("activeMilliseconds" > 0 AND "activeMilliseconds" <= 120000),
    CONSTRAINT "FocusInterval_kind_check" CHECK ("kind" IN ('WORK', 'BREAK') AND "intervalIndex" BETWEEN 0 AND 2)
);
INSERT INTO "new_FocusInterval" ("id", "sessionId", "intervalIndex", "revision", "kind", "dateKey", "startedAt", "endedAt", "activeMilliseconds")
SELECT "id", "sessionId", "intervalIndex", "revision", "kind", "dateKey", "startedAt", "endedAt", "activeMilliseconds" FROM "FocusInterval";
DROP TABLE "FocusInterval";
ALTER TABLE "new_FocusInterval" RENAME TO "FocusInterval";
CREATE INDEX "FocusInterval_dateKey_kind_idx" ON "FocusInterval"("dateKey", "kind");
CREATE INDEX "FocusInterval_sessionId_intervalIndex_idx" ON "FocusInterval"("sessionId", "intervalIndex");
CREATE UNIQUE INDEX "FocusInterval_sessionId_revision_dateKey_key" ON "FocusInterval"("sessionId", "revision", "dateKey");
COMMIT;
