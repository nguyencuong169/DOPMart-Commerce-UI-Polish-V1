-- Additive migration for an existing DOP Mart database. Run once before deploying the new API.
BEGIN;
CREATE TABLE "OrderCostAdjustment" (
  "id" TEXT PRIMARY KEY,
  "receiptItemId" TEXT NOT NULL REFERENCES "StockReceiptItem"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "orderItemId" TEXT NOT NULL REFERENCES "OrderItem"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "auditId" TEXT NOT NULL REFERENCES "AuditLog"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "previousCost" BIGINT NOT NULL CHECK ("previousCost" >= 0),
  "correctedCost" BIGINT NOT NULL CHECK ("correctedCost" >= 0),
  "amount" BIGINT NOT NULL CHECK ("amount" <> 0 AND "amount" = "correctedCost" - "previousCost"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderCostAdjustment_auditId_orderItemId_key" UNIQUE ("auditId", "orderItemId")
);
CREATE INDEX "OrderCostAdjustment_orderItemId_idx" ON "OrderCostAdjustment" ("orderItemId");
CREATE INDEX "OrderCostAdjustment_receiptItemId_idx" ON "OrderCostAdjustment" ("receiptItemId");
COMMIT;
