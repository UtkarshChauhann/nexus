-- CreateTable
CREATE TABLE "Distraction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "focusSessionId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL,
    "dateKey" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Distraction_focusSessionId_fkey" FOREIGN KEY ("focusSessionId") REFERENCES "FocusSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ParkingLotItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "reviewedAt" DATETIME,
    "archivedAt" DATETIME,
    "deletedAt" DATETIME,
    "sourceFocusSessionId" TEXT,
    CONSTRAINT "ParkingLotItem_sourceFocusSessionId_fkey" FOREIGN KEY ("sourceFocusSessionId") REFERENCES "FocusSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Distraction_requestId_key" ON "Distraction"("requestId");

-- CreateIndex
CREATE INDEX "Distraction_focusSessionId_type_idx" ON "Distraction"("focusSessionId", "type");

-- CreateIndex
CREATE INDEX "Distraction_dateKey_type_idx" ON "Distraction"("dateKey", "type");

-- CreateIndex
CREATE INDEX "Distraction_type_idx" ON "Distraction"("type");

-- CreateIndex
CREATE UNIQUE INDEX "ParkingLotItem_requestId_key" ON "ParkingLotItem"("requestId");

-- CreateIndex
CREATE INDEX "ParkingLotItem_deletedAt_archivedAt_reviewedAt_createdAt_idx" ON "ParkingLotItem"("deletedAt", "archivedAt", "reviewedAt", "createdAt");

-- CreateIndex
CREATE INDEX "ParkingLotItem_sourceFocusSessionId_idx" ON "ParkingLotItem"("sourceFocusSessionId");
