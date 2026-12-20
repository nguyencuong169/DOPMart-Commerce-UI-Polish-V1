-- Additive migration for PartnerStore ("Gian hàng liên kết")
CREATE TABLE IF NOT EXISTS "PartnerStore" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL DEFAULT '',
  "description" TEXT NOT NULL DEFAULT '',
  "ownerName" TEXT NOT NULL DEFAULT '',
  "contactInfo" TEXT NOT NULL DEFAULT '',
  "themeTone" TEXT NOT NULL DEFAULT 'orange' CHECK ("themeTone" IN ('orange','navy','green','purple','community')),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE','PAUSED','ARCHIVED')),
  "dailyHours" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "PartnerStore_status_sortOrder_idx" ON "PartnerStore"("status", "sortOrder");

ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "partnerStoreId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Product_partnerStoreId_fkey'
  ) THEN
    ALTER TABLE "Product"
      ADD CONSTRAINT "Product_partnerStoreId_fkey"
      FOREIGN KEY ("partnerStoreId") REFERENCES "PartnerStore"("id")
      ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Product_partnerStoreId_active_idx" ON "Product"("partnerStoreId", "active");
