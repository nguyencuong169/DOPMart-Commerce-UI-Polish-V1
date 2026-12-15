BEGIN;
CREATE TABLE IF NOT EXISTS "SavedVoucher" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "promotionCode" TEXT NOT NULL REFERENCES "Promotion"("code") ON UPDATE CASCADE ON DELETE CASCADE,
  "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("customerId", "promotionCode")
);
CREATE INDEX IF NOT EXISTS "SavedVoucher_promotionCode_idx" ON "SavedVoucher"("promotionCode");
COMMIT;
