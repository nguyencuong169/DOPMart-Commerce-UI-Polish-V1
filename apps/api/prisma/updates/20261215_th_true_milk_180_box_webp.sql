-- Stage the WebP files on PRODUCT_IMAGES_ROOT before applying.
-- Replace only the canonical seeded single-box paths. Preserve staff overrides and cleared images.
BEGIN;
UPDATE "ProductUnit" AS u
SET "imagePath" = m.webp
FROM (VALUES
  ('sku-00058', 'uploads/products/sku-00058/box.jpg', 'uploads/products/sku-00058/box.webp'),
  ('sku-00355', 'uploads/products/sku-00355/box.jpg', 'uploads/products/sku-00355/box.webp')
) AS m(sku, previous, webp)
WHERE u."productId" = m.sku AND u."multiplier" = 1 AND u."imagePath" = m.previous;
COMMIT;
