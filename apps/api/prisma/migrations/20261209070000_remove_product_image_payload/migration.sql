-- Product image bytes live only in API filesystem storage.
-- Product.imagePath is the sole persisted image reference.
ALTER TABLE "Product" DROP COLUMN IF EXISTS "imageData";
