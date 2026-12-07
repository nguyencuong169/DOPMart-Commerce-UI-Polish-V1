CREATE TABLE "StockReceipt" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "supplierName" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmedAt" TIMESTAMP(3),
  CONSTRAINT "StockReceipt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StockReceipt_reference_key" ON "StockReceipt"("reference");
CREATE INDEX "StockReceipt_status_createdAt_idx" ON "StockReceipt"("status", "createdAt");
CREATE TABLE "StockReceiptItem" (
  "id" TEXT NOT NULL,
  "receiptId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitCost" INTEGER NOT NULL,
  CONSTRAINT "StockReceiptItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StockReceiptItem_receiptId_productId_key" ON "StockReceiptItem"("receiptId", "productId");
ALTER TABLE "StockReceiptItem" ADD CONSTRAINT "StockReceiptItem_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "StockReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockReceiptItem" ADD CONSTRAINT "StockReceiptItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD COLUMN "receiptId" TEXT;
CREATE INDEX "StockMovement_receiptId_idx" ON "StockMovement"("receiptId");
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "StockReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;