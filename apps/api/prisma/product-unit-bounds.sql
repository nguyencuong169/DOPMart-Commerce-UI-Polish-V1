-- Existing databases only. Inspect invalid rows first. Never rewrite purchase history.
SELECT id, price, multiplier FROM "ProductUnit" WHERE price < 0 OR multiplier <= 0;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ProductUnit" WHERE price < 0 OR multiplier <= 0) THEN
    RAISE EXCEPTION 'Review invalid ProductUnit prices and multipliers before migration';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = '"ProductUnit"'::regclass AND conname = 'ProductUnit_price_nonnegative') THEN
    ALTER TABLE "ProductUnit" ADD CONSTRAINT "ProductUnit_price_nonnegative" CHECK (price >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = '"ProductUnit"'::regclass AND conname = 'ProductUnit_multiplier_positive') THEN
    ALTER TABLE "ProductUnit" ADD CONSTRAINT "ProductUnit_multiplier_positive" CHECK (multiplier > 0) NOT VALID;
  END IF;
END $$;
COMMIT;
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public."ProductUnit" VALIDATE CONSTRAINT "ProductUnit_price_nonnegative",
  VALIDATE CONSTRAINT "ProductUnit_multiplier_positive";
COMMIT;
