-- Checkout records provenance only for new orders. Leave existing rows NULL:
-- a legacy order without a linked group has no independently known channel.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "sourceChannel" TEXT;
