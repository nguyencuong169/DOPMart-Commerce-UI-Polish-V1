ALTER TABLE "Product" ADD COLUMN "imagePath" TEXT;

CREATE INDEX "Product_imagePath_idx" ON "Product" ("imagePath");
