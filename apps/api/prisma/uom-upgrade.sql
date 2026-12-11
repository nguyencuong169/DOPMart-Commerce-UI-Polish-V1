-- Additive multi-unit-of-measure upgrade. Safe to run on an existing DOPMart database.
-- Does not drop, truncate, or recreate application data.
BEGIN;

CREATE TABLE IF NOT EXISTS "ProductUnit" (
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "conversionRate" INTEGER NOT NULL CHECK ("conversionRate" > 0),
  "price" INTEGER NOT NULL CHECK ("price" >= 0),
  "isBaseUnit" BOOLEAN NOT NULL DEFAULT false,
  "isSellable" BOOLEAN NOT NULL DEFAULT true,
  "isPurchasable" BOOLEAN NOT NULL DEFAULT true,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "ProductUnit_productId_name_key" UNIQUE ("productId", "name")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProductUnit_one_base_unit" ON "ProductUnit"("productId") WHERE "isBaseUnit";
CREATE INDEX IF NOT EXISTS "ProductUnit_productId_active_idx" ON "ProductUnit"("productId", "active");

INSERT INTO "ProductUnit" ("id","productId","name","conversionRate","price","isBaseUnit","isSellable","isPurchasable","active")
SELECT 'base-' || p."id", p."id", COALESCE(NULLIF(BTRIM(p."unit"), ''), 'đơn vị'), 1, p."price", true, true, true, true
FROM "Product" p
WHERE NOT EXISTS (SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p."id" AND u."isBaseUnit");

ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "selectedQuantity" INTEGER;
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "unitNameAtSale" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "conversionRateAtSale" INTEGER;
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "baseQuantity" INTEGER;
UPDATE "OrderItem" oi SET
  "selectedQuantity"=COALESCE(oi."selectedQuantity",oi."quantity"),
  "unitNameAtSale"=COALESCE(oi."unitNameAtSale",p."unit"),
  "conversionRateAtSale"=COALESCE(oi."conversionRateAtSale",1),
  "baseQuantity"=COALESCE(oi."baseQuantity",oi."quantity")
FROM "Product" p WHERE p."id"=oi."productId";

ALTER TABLE "StockReceiptItem" ADD COLUMN IF NOT EXISTS "unitId" TEXT;
ALTER TABLE "StockReceiptItem" ADD COLUMN IF NOT EXISTS "unitNameAtReceipt" TEXT;
ALTER TABLE "StockReceiptItem" ADD COLUMN IF NOT EXISTS "conversionRateAtReceipt" INTEGER;
ALTER TABLE "StockReceiptItem" ADD COLUMN IF NOT EXISTS "baseQuantity" INTEGER;
UPDATE "StockReceiptItem" sri SET
  "unitId"='base-' || p."id",
  "unitNameAtReceipt"=COALESCE(NULLIF(BTRIM(p."unit"),''),'đơn vị'),
  "conversionRateAtReceipt"=1,
  "baseQuantity"=sri."quantity"
FROM "Product" p WHERE p."id"=sri."productId" AND sri."unitId" IS NULL;
ALTER TABLE "StockReceiptItem" ADD CONSTRAINT "StockReceiptItem_unitId_fkey"
  FOREIGN KEY ("unitId") REFERENCES "ProductUnit"("id") ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "StockReceiptItem" DROP CONSTRAINT IF EXISTS "StockReceiptItem_receiptId_productId_key";
ALTER TABLE "StockReceiptItem" ADD CONSTRAINT "StockReceiptItem_receiptId_productId_unitId_key"
  UNIQUE ("receiptId","productId","unitId");

ALTER TABLE "CartItem" ADD COLUMN IF NOT EXISTS "id" TEXT;
UPDATE "CartItem" SET "id"=md5("customerId" || ':' || "productId") WHERE "id" IS NULL;
ALTER TABLE "CartItem" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "CartItem" ADD COLUMN IF NOT EXISTS "unitId" TEXT;
ALTER TABLE "CartItem" DROP CONSTRAINT IF EXISTS "CartItem_pkey";
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_pkey" PRIMARY KEY ("id");
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_customerId_productId_unitId_key"
  UNIQUE ("customerId","productId","unitId");
CREATE INDEX IF NOT EXISTS "CartItem_customerId_productId_idx" ON "CartItem"("customerId","productId");

COMMIT;
