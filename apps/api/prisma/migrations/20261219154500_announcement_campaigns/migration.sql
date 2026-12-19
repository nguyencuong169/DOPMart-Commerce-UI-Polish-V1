-- Add in-app opt-in and drafts. Does not enroll or notify existing customers.
BEGIN;

CREATE TABLE IF NOT EXISTS "CustomerNotificationPreference" (
  "customerId" TEXT PRIMARY KEY REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "news" BOOLEAN NOT NULL DEFAULT false,
  "promotions" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "AnnouncementCampaign" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('news','promotions')),
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" >= 1),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdById" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "publishedAt" TIMESTAMP(3),
  "publishedById" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "recipientCount" INTEGER,
  CHECK (("publishedAt" IS NULL AND "recipientCount" IS NULL) OR
         ("publishedAt" IS NOT NULL AND "recipientCount" IS NOT NULL AND "recipientCount" > 0))
);
CREATE INDEX IF NOT EXISTS "AnnouncementCampaign_updatedAt_id_idx" ON "AnnouncementCampaign"("updatedAt","id");
ALTER TABLE "CustomerNotification"
  ADD COLUMN IF NOT EXISTS "campaignId" TEXT REFERENCES "AnnouncementCampaign"("id") ON UPDATE CASCADE ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerNotification_customerId_campaignId_key" ON "CustomerNotification"("customerId","campaignId");
CREATE INDEX IF NOT EXISTS "CustomerNotification_campaignId_idx" ON "CustomerNotification"("campaignId");
COMMIT;
