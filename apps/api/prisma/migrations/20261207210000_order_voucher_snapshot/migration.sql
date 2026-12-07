ALTER TABLE "Order"
  ADD COLUMN "promotionCode" TEXT,
  ADD COLUMN "promotionKind" TEXT,
  ADD COLUMN "promotionValue" INTEGER,
  ADD COLUMN "merchandiseDiscount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "shippingDiscount" INTEGER NOT NULL DEFAULT 0;

-- Existing orders only stored a combined discount. Preserve the historical amount
-- as merchandise discount without inventing a voucher identity or type.
UPDATE "Order"
SET "merchandiseDiscount" = "discount", "shippingDiscount" = 0
WHERE "discount" > 0;
