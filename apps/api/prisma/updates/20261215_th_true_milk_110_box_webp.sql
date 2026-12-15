-- Install the new WebP in PRODUCT_IMAGES_ROOT first. Keep custom or cleared photos.
BEGIN;
UPDATE "ProductUnit" SET "imagePath" = 'uploads/products/sku-00362/box.webp'
WHERE "id" = 'unit-00362-box'
  AND "productId" = 'sku-00362'
  AND "multiplier" = 1
  AND "imagePath" = 'uploads/products/sku-00362/box.jpg';
COMMIT;
