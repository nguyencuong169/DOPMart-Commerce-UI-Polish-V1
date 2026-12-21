-- Additive DOP Mart marketplace rollout. No account is assigned and no order is rewritten.
BEGIN;
ALTER TABLE "PartnerStore" DROP CONSTRAINT IF EXISTS "PartnerStore_status_check";
ALTER TABLE "PartnerStore" ADD CONSTRAINT "PartnerStore_status_check" CHECK ("status" IN ('ACTIVE','PAUSED','ARCHIVED','PENDING'));
-- AlterTable
ALTER TABLE "PartnerStore" ADD COLUMN     "logoPath" TEXT,
ADD COLUMN     "operationsContact" TEXT,
ADD COLUMN     "ownerCustomerId" TEXT,
ADD COLUMN     "ownerPaused" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "sellerOrderId" TEXT;

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "sellerCustomerId" TEXT,
ADD COLUMN     "sellerOperationKey" TEXT;

-- CreateTable
CREATE TABLE "SellerOrder" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sellerKey" TEXT NOT NULL,
    "partnerStoreId" TEXT,
    "sellerName" TEXT NOT NULL,
    "managedBySeller" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "subtotal" INTEGER NOT NULL,
    "shippingFee" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "voucherCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SellerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerVoucher" (
    "id" TEXT NOT NULL,
    "partnerStoreId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "minimum" INTEGER NOT NULL DEFAULT 0,
    "quantityLimit" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),

    CONSTRAINT "PartnerVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SellerOrder_partnerStoreId_status_completedAt_idx" ON "SellerOrder"("partnerStoreId", "status", "completedAt");

-- CreateIndex
CREATE INDEX "SellerOrder_partnerStoreId_voucherCode_status_idx" ON "SellerOrder"("partnerStoreId", "voucherCode", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SellerOrder_orderId_sellerKey_key" ON "SellerOrder"("orderId", "sellerKey");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerVoucher_partnerStoreId_code_key" ON "PartnerVoucher"("partnerStoreId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerStore_ownerCustomerId_key" ON "PartnerStore"("ownerCustomerId");

-- CreateIndex
CREATE INDEX "OrderItem_sellerOrderId_idx" ON "OrderItem"("sellerOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_sellerCustomerId_sellerOperationKey_key" ON "StockMovement"("sellerCustomerId", "sellerOperationKey");

-- AddForeignKey
ALTER TABLE "PartnerStore" ADD CONSTRAINT "PartnerStore_ownerCustomerId_fkey" FOREIGN KEY ("ownerCustomerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_sellerOrderId_fkey" FOREIGN KEY ("sellerOrderId") REFERENCES "SellerOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerOrder" ADD CONSTRAINT "SellerOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerOrder" ADD CONSTRAINT "SellerOrder_partnerStoreId_fkey" FOREIGN KEY ("partnerStoreId") REFERENCES "PartnerStore"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerVoucher" ADD CONSTRAINT "PartnerVoucher_partnerStoreId_fkey" FOREIGN KEY ("partnerStoreId") REFERENCES "PartnerStore"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
