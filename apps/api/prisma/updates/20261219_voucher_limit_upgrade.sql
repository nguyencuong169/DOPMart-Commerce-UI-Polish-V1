-- Equivalent to the original voucher-limit migration, including on a fresh DDL or a partly upgraded DB.
ALTER TABLE "Promotion" ADD COLUMN IF NOT EXISTS "quantityLimit" INTEGER NOT NULL DEFAULT 0;
DO $voucher_limit$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."Promotion"'::regclass AND contype = 'c'
      AND conname IN ('Promotion_quantityLimit_nonnegative', 'Promotion_quantityLimit_check')
  ) THEN
    ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_quantityLimit_nonnegative"
      CHECK ("quantityLimit" >= 0);
  END IF;
END
$voucher_limit$;
