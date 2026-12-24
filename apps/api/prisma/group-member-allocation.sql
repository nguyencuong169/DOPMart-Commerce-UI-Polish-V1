-- Additive upgrade for existing DOP Mart databases. Rehearse on a backup first.
-- No reset, no backfill: only checkout-time data can be immutable sale snapshots.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
ALTER TABLE "GroupOrder" ADD COLUMN IF NOT EXISTS "memberAllocationSnapshot" JSONB;
COMMIT;
