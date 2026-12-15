-- Runtime update for seeded product units only. Match the previous exact path
-- so staff-edited and explicitly removed images stay unchanged.
BEGIN;
UPDATE "ProductUnit" AS u SET "imagePath" = images.replacement
FROM (VALUES
  ('unit-05823-cup', 'uploads/products/sku-05823/cup.jpg', 'uploads/products/sku-05823/studio-cup.webp'),
  ('unit-13828-cup', 'uploads/products/sku-13828/cup.jpg', 'uploads/products/sku-13828/studio-cup.webp'),
  ('unit-00058-carton', 'uploads/products/sku-00058/carton.jpg', 'uploads/products/sku-00058/studio-carton.webp'),
  ('unit-00355-carton', 'uploads/products/sku-00355/carton.jpg', 'uploads/products/sku-00355/studio-carton.webp'),
  ('unit-07617-carton', 'uploads/products/sku-07617/carton.jpg', 'uploads/products/sku-07617/studio-carton.webp'),
  ('unit-07617-pack', 'uploads/products/sku-07617/pack.webp', 'uploads/products/sku-07617/studio-pack.webp')
) AS images(id, prior, replacement)
WHERE u."id" = images.id AND u."imagePath" = images.prior;
COMMIT;
