-- Backward-compatible for old rows. Does not modify paid orders, inventory or movements.
BEGIN;
ALTER TABLE "GroupOrderItem" ADD COLUMN IF NOT EXISTS "unitId" TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS "GroupOrderItem_memberId_productId_unitId_key"
 ON "GroupOrderItem"("memberId","productId","unitId");
ALTER TABLE "GroupOrderItem" DROP CONSTRAINT IF EXISTS "GroupOrderItem_memberId_productId_key";
DROP INDEX IF EXISTS "GroupOrderItem_memberId_productId_key";
COMMIT;
