-- Install the new WebP in PRODUCT_IMAGES_ROOT first. Keep any custom or cleared image.
BEGIN;
UPDATE "ProductUnit" SET "imagePath" = 'uploads/products/sku-04990/can.webp'
WHERE "id" = 'unit-04990-can'
  AND "productId" = 'sku-04990'
  AND "multiplier" = 1
  AND "imagePath" = 'uploads/products/sku-04990/can.jpg';
COMMIT;
