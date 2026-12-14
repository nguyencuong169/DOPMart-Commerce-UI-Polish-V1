-- AlterTable
ALTER TABLE "Promotion" ADD COLUMN "quantityLimit" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_quantityLimit_nonnegative" CHECK ("quantityLimit" >= 0);
