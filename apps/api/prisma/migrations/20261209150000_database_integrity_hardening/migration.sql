-- Integrity hardening after the initial test schema review.
-- Corrective constraints are additive; previously applied migrations remain immutable.

-- Repair products with still-open orders that had no Inventory row when
-- the reservation migration ran. With no historical on-hand record, reserve
-- exactly the outstanding demand so available stock is conservatively zero.
INSERT INTO "Inventory" ("productId", "quantity", "reservedQuantity", "updatedAt")
SELECT oi."productId", SUM(oi."quantity")::INTEGER, SUM(oi."quantity")::INTEGER, CURRENT_TIMESTAMP
FROM "OrderItem" oi
JOIN "Order" o ON o."id" = oi."orderId"
WHERE o."status" IN ('pending', 'confirmed', 'shipping')
  AND NOT EXISTS (SELECT 1 FROM "Inventory" i WHERE i."productId" = oi."productId")
GROUP BY oi."productId";

-- quantity is physical on-hand stock; reservedQuantity is a subset held for open orders.
ALTER TABLE "Inventory"
  ADD CONSTRAINT "Inventory_quantity_nonnegative_check" CHECK ("quantity" >= 0),
  ADD CONSTRAINT "Inventory_reservedQuantity_nonnegative_check" CHECK ("reservedQuantity" >= 0),
  ADD CONSTRAINT "Inventory_reservedQuantity_lte_quantity_check" CHECK ("reservedQuantity" <= "quantity");

ALTER TABLE "Product"
  ADD CONSTRAINT "Product_price_nonnegative_check" CHECK ("price" >= 0),
  ADD CONSTRAINT "Product_costPrice_nonnegative_check" CHECK ("costPrice" >= 0),
  ADD CONSTRAINT "Product_oldPrice_nonnegative_check" CHECK ("oldPrice" IS NULL OR "oldPrice" >= 0),
  ADD CONSTRAINT "Product_target_positive_check" CHECK ("target" > 0);

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_subtotal_nonnegative_check" CHECK ("subtotal" >= 0),
  ADD CONSTRAINT "Order_shippingFee_nonnegative_check" CHECK ("shippingFee" >= 0),
  ADD CONSTRAINT "Order_discount_nonnegative_check" CHECK ("discount" >= 0),
  ADD CONSTRAINT "Order_merchandiseDiscount_nonnegative_check" CHECK ("merchandiseDiscount" >= 0),
  ADD CONSTRAINT "Order_shippingDiscount_nonnegative_check" CHECK ("shippingDiscount" >= 0),
  ADD CONSTRAINT "Order_total_nonnegative_check" CHECK ("total" >= 0),
  ADD CONSTRAINT "Order_promotionValue_nonnegative_check" CHECK ("promotionValue" IS NULL OR "promotionValue" >= 0);

-- Preserve the purchased product name independently from future catalog edits.
ALTER TABLE "OrderItem" ADD COLUMN "productNameAtSale" TEXT;
UPDATE "OrderItem" oi
SET "productNameAtSale" = p."name"
FROM "Product" p
WHERE p."id" = oi."productId";

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_quantity_positive_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "OrderItem_unitPrice_nonnegative_check" CHECK ("unitPrice" >= 0),
  ADD CONSTRAINT "OrderItem_unitCostAtSale_nonnegative_check" CHECK ("unitCostAtSale" IS NULL OR "unitCostAtSale" >= 0);

ALTER TABLE "Promotion"
  ADD CONSTRAINT "Promotion_value_nonnegative_check" CHECK ("value" >= 0),
  ADD CONSTRAINT "Promotion_minimum_nonnegative_check" CHECK ("minimum" >= 0),
  ADD CONSTRAINT "Promotion_quantityLimit_nonnegative_check" CHECK ("quantityLimit" >= 0);

ALTER TABLE "Combo"
  ADD CONSTRAINT "Combo_quantityLimit_nonnegative_check" CHECK ("quantityLimit" >= 0),
  ADD CONSTRAINT "Combo_quantitySold_nonnegative_check" CHECK ("quantitySold" >= 0),
  ADD CONSTRAINT "Combo_comboPrice_positive_check" CHECK ("comboPrice" > 0),
  ADD CONSTRAINT "Combo_discountPct_range_check" CHECK ("discountPct" BETWEEN 0 AND 100),
  ADD CONSTRAINT "Combo_date_range_check" CHECK ("startDate" IS NULL OR "endDate" IS NULL OR "startDate" <= "endDate");

ALTER TABLE "ComboItem"
  ADD CONSTRAINT "ComboItem_qty_positive_check" CHECK ("qty" > 0),
  ADD CONSTRAINT "ComboItem_discountPct_range_check" CHECK ("discountPct" IS NULL OR "discountPct" BETWEEN 0 AND 100);

ALTER TABLE "StockReceiptItem"
  ADD CONSTRAINT "StockReceiptItem_quantity_positive_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "StockReceiptItem_unitCost_nonnegative_check" CHECK ("unitCost" >= 0);
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_delta_nonzero_check" CHECK ("delta" <> 0);
ALTER TABLE "CartItem"
  ADD CONSTRAINT "CartItem_quantity_positive_check" CHECK ("quantity" > 0);
ALTER TABLE "GroupOrderItem"
  ADD CONSTRAINT "GroupOrderItem_quantity_positive_check" CHECK ("quantity" > 0);
ALTER TABLE "OrderCombo"
  ADD CONSTRAINT "OrderCombo_quantity_positive_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "OrderCombo_unitPrice_nonnegative_check" CHECK ("unitPrice" >= 0);

-- A group item must reference a member of that same group.
CREATE UNIQUE INDEX "GroupOrderMember_groupId_id_key" ON "GroupOrderMember"("groupId", "id");
ALTER TABLE "GroupOrderItem" DROP CONSTRAINT "GroupOrderItem_memberId_fkey";
ALTER TABLE "GroupOrderItem"
  ADD CONSTRAINT "GroupOrderItem_groupId_memberId_fkey"
  FOREIGN KEY ("groupId", "memberId")
  REFERENCES "GroupOrderMember"("groupId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Every stock action and audit actor must point to a real staff account.
ALTER TABLE "StockReceipt"
  ADD CONSTRAINT "StockReceipt_createdBy_fkey"
  FOREIGN KEY ("createdBy") REFERENCES "Staff"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
-- System-generated movements may have no human staff actor.
ALTER TABLE "StockMovement" ALTER COLUMN "staffId" DROP NOT NULL;
UPDATE "StockMovement" movement
SET "staffId" = NULL
WHERE "staffId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Staff" staff WHERE staff."id" = movement."staffId");
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "Staff"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "AuditLog" audit
SET "staffId" = NULL
WHERE "staffId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Staff" staff WHERE staff."id" = audit."staffId");
ALTER TABLE "AuditLog"
  ADD CONSTRAINT "AuditLog_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "Staff"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");
CREATE INDEX "StockReceipt_createdBy_idx" ON "StockReceipt"("createdBy");
CREATE INDEX "StockReceiptItem_productId_idx" ON "StockReceiptItem"("productId");
CREATE INDEX "StockMovement_staffId_createdAt_idx" ON "StockMovement"("staffId", "createdAt");
