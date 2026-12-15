-- Apply only after the 11 files are available on PRODUCT_IMAGES_ROOT.
-- API/DB owns live photos; preserve custom or cleared paths.
BEGIN;
SET LOCAL lock_timeout TO '5s';
UPDATE "Product" AS p SET "imagePath" = mapping.current
FROM (VALUES
  ('sku-13828', 'uploads/products/sku-13828/packshot.webp', 'uploads/products/sku-13828/studio-product.webp'),
  ('sku-20219', 'uploads/products/sku-20219/packshot.webp', 'uploads/products/sku-20219/studio-product.webp'),
  ('sku-27976', 'uploads/products/sku-27976/packshot.webp', 'uploads/products/sku-27976/studio-product.webp'),
  ('sku-27983', 'uploads/products/sku-27983/packshot.webp', 'uploads/products/sku-27983/studio-product.webp'),
  ('sku-27990', 'uploads/products/sku-27990/packshot.webp', 'uploads/products/sku-27990/studio-product.webp'),
  ('sku-80022', 'uploads/products/sku-80022/packshot.webp', 'uploads/products/sku-80022/studio-product.webp'),
  ('sku-00341', 'uploads/products/sku-00341/packshot.webp', 'uploads/products/sku-00341/studio-product.webp'),
  ('sku-00334', 'uploads/products/sku-00334/packshot.webp', 'uploads/products/sku-00334/studio-product.webp'),
  ('sku-00457', 'uploads/products/sku-00457/packshot.webp', 'uploads/products/sku-00457/studio-product.webp'),
  ('sku-05823', 'uploads/products/sku-05823/packshot.webp', 'uploads/products/sku-05823/studio-product.webp'),
  ('sku-09943', 'uploads/products/sku-09943/packshot.webp', 'uploads/products/sku-09943/studio-product.webp')
) AS mapping(id, prior, current)
WHERE p."id" = mapping.id AND p."imagePath" = mapping.prior;

UPDATE "ProductUnit" AS p SET "imagePath" = mapping.current
FROM (VALUES
  ('unit-13828-pack', 'uploads/products/sku-13828/packshot.webp', 'uploads/products/sku-13828/studio-product.webp'),
  ('unit-05823-pack', 'uploads/products/sku-05823/packshot.webp', 'uploads/products/sku-05823/studio-product.webp')
) AS mapping(id, prior, current)
WHERE p."id" = mapping.id AND p."imagePath" = mapping.prior;

COMMIT;
