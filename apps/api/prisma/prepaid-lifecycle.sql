BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
LOCK TABLE "PrepaidPurchase", "PrepaidCard", "PrepaidEntry" IN ACCESS EXCLUSIVE MODE;
ALTER TABLE "PrepaidPurchase" ADD COLUMN "recipientId" TEXT, ADD COLUMN "expiresAt" TIMESTAMP(3);
ALTER TABLE "PrepaidCard" ADD COLUMN "linkIssuedAt" TIMESTAMP(3), ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "suspended" BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN "reversed" BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE "PrepaidCard" SET "linkIssuedAt" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') WHERE "ownerCustomerId" IS NULL;
UPDATE "PrepaidPurchase" SET "expiresAt" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + interval '24 hours' WHERE status='PENDING';
ALTER TABLE "PrepaidPurchase" DROP CONSTRAINT "PrepaidPurchase_confirmation", ADD CONSTRAINT "PrepaidPurchase_confirmation" CHECK (
        ("status" IN ('PENDING','CANCELLED','EXPIRED') AND "paymentReference" IS NULL AND "confirmedAt" IS NULL AND "confirmedByStaffId" IS NULL)
        OR ("status" = 'CONFIRMED' AND "paymentReference" IS NOT NULL AND "confirmedAt" IS NOT NULL AND "confirmedByStaffId" IS NOT NULL)
    );
ALTER TABLE "PrepaidEntry" DROP CONSTRAINT "PrepaidEntry_kind_amount", ADD CONSTRAINT "PrepaidEntry_kind_amount" CHECK (
        ("kind" = 'REVERSAL' AND "orderId" IS NULL AND "amount" < 0)
        OR ("kind" = 'ISSUE' AND "orderId" IS NULL AND "amount" > 0)
        OR ("kind" = 'DEBIT' AND "orderId" IS NOT NULL AND "amount" < 0)
        OR ("kind" = 'REFUND' AND "orderId" IS NOT NULL AND "amount" > 0)
    );
COMMIT;
