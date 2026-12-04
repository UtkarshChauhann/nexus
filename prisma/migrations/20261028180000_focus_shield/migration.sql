-- Optional settings and a single revocable local extension pairing. No activity changes.
ALTER TABLE "AppSettings" ADD COLUMN "focusShield" JSONB;
ALTER TABLE "AppSettings" ADD COLUMN "shieldPairing" JSONB;
ALTER TABLE "AppSettings" ADD COLUMN "shieldReceipt" JSONB;
