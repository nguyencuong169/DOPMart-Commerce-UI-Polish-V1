-- Install sku-00355/pack-180ml-dd3b9ff1.webp under PRODUCT_IMAGES_ROOT first.
-- Keep single boxes, cases, other SKUs, and manually uploaded images unchanged.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $update$
DECLARE
  dest constant text := 'uploads/products/sku-00355/pack-180ml-dd3b9ff1.webp';
  cover text;
  pack text;
BEGIN
  SELECT "imagePath" INTO STRICT cover FROM "Product"
    WHERE id = 'sku-00355' AND active FOR UPDATE;
  SELECT "imagePath" INTO STRICT pack FROM "ProductUnit"
    WHERE id = 'unit-00355-pack' AND "productId" = 'sku-00355'
      AND "isDefault" AND multiplier = 4 FOR UPDATE;
  IF cover IS NULL OR pack IS NULL OR
     cover NOT IN (dest, 'uploads/products/sku-00355/packshot.webp') OR
     pack NOT IN (dest, 'uploads/products/sku-00355/pack.jpg',
                   'uploads/products/sku-00355/pack.webp',
                   'uploads/products/sku-00355/packshot.webp') THEN
    RAISE EXCEPTION 'Custom or cleared photo on sku-00355. Use Admin to replace it.';
  END IF;
  UPDATE "Product" SET "imagePath" = dest
    WHERE id = 'sku-00355' AND "imagePath" IS DISTINCT FROM dest;
  UPDATE "ProductUnit" SET "imagePath" = dest
    WHERE id = 'unit-00355-pack' AND "productId" = 'sku-00355' AND "imagePath" IS DISTINCT FROM dest;
END
$update$;
COMMIT;
