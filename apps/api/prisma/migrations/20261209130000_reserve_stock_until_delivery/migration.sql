ALTER TABLE "Inventory"
ADD COLUMN "reservedQuantity" INTEGER NOT NULL DEFAULT 0;

-- Before this migration, checkout immediately reduced Inventory.quantity.
-- Reconstruct on-hand quantity for orders that are still awaiting delivery,
-- and move those units into reservations so available stock stays unchanged.
WITH "openOrderStock" AS (
  SELECT oi."productId", SUM(oi."quantity")::INTEGER AS quantity
  FROM "OrderItem" oi
  INNER JOIN "Order" o ON o.id = oi."orderId"
  WHERE o.status IN ('pending', 'confirmed', 'shipping')
  GROUP BY oi."productId"
)
UPDATE "Inventory" i
SET
  "quantity" = i."quantity" + s.quantity,
  "reservedQuantity" = s.quantity
FROM "openOrderStock" s
WHERE i."productId" = s."productId";
