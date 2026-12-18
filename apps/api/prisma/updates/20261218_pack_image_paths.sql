-- Normalize known historical URL pairs. Keep custom images, non-default
-- variants, and all commercial data unchanged. Old files are not deleted.
BEGIN;

UPDATE "ProductUnit" AS u
SET "imagePath" = known.canonical
FROM (VALUES
  ('sku-00058', 'unit-00058-pack', 'uploads/products/sku-00058/pack.webp', 'uploads/products/sku-00058/packshot.webp'),
  ('sku-00355', 'unit-00355-pack', 'uploads/products/sku-00355/pack.jpg', 'uploads/products/sku-00355/packshot.webp'),
  ('sku-04990', 'unit-04990-pack', 'uploads/products/sku-04990/pack.webp', 'uploads/products/sku-04990/packshot.webp'),
  ('sku-07617', 'unit-07617-can', 'uploads/products/sku-07617/can.webp', 'uploads/products/sku-07617/packshot.webp')
) AS known(product_id, unit_id, previous, canonical)
JOIN "Product" p ON p.id = known.product_id
WHERE u.id = known.unit_id
  AND u."productId" = known.product_id
  AND u."imagePath" = known.previous
  AND p."imagePath" = known.canonical;

COMMIT;
