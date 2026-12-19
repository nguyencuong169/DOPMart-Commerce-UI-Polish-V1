-- Additive migration; does not recreate orders, customers, staff or their history.
BEGIN;

CREATE TABLE IF NOT EXISTS "CustomerNotification" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "href" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3)
);

CREATE TABLE IF NOT EXISTS "StaffNotification" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "href" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "StaffNotificationRead" (
  "notificationId" TEXT NOT NULL REFERENCES "StaffNotification"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "staffId" TEXT NOT NULL REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("notificationId", "staffId")
);

CREATE INDEX IF NOT EXISTS "CustomerNotification_customerId_createdAt_id_idx" ON "CustomerNotification"("customerId","createdAt","id");
CREATE INDEX IF NOT EXISTS "CustomerNotification_customerId_readAt_idx" ON "CustomerNotification"("customerId","readAt");
CREATE INDEX IF NOT EXISTS "StaffNotification_createdAt_id_idx" ON "StaffNotification"("createdAt","id");
CREATE INDEX IF NOT EXISTS "StaffNotificationRead_staffId_idx" ON "StaffNotificationRead"("staffId");
COMMIT;
