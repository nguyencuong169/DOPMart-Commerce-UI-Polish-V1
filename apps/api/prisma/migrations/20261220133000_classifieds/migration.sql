-- Apply ONCE to the approved existing DB after backup; no reset or seed.
BEGIN;
SET LOCAL search_path TO public;
SET LOCAL lock_timeout = '5s';
SET LOCAL TIME ZONE 'UTC';
-- Additive office board storage; never seed live listings from browser samples.
CREATE TABLE "ClassifiedPost" (
  "id" TEXT PRIMARY KEY,
  "ownerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestId" TEXT NOT NULL CHECK (length("requestId") BETWEEN 24 AND 64),
  "type" TEXT NOT NULL CHECK ("type" IN ('Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ')),
  "title" TEXT NOT NULL CHECK (length(btrim("title")) BETWEEN 1 AND 70),
  "body" TEXT NOT NULL CHECK (length(btrim("body")) BETWEEN 1 AND 500),
  "contact" TEXT NOT NULL CHECK (length(btrim("contact")) BETWEEN 1 AND 85),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  CHECK ("expiresAt" > "createdAt")
);
CREATE UNIQUE INDEX "ClassifiedPost_ownerId_requestId_key" ON "ClassifiedPost"("ownerId", "requestId");
CREATE INDEX "ClassifiedPost_ownerId_createdAt_idx" ON "ClassifiedPost"("ownerId", "createdAt");
CREATE INDEX "ClassifiedPost_deletedAt_endedAt_expiresAt_idx" ON "ClassifiedPost"("deletedAt", "endedAt", "expiresAt");

CREATE TABLE "ClassifiedReport" (
  "postId" TEXT NOT NULL REFERENCES "ClassifiedPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reporterId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason" TEXT NOT NULL CHECK ("reason" IN ('Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hiddenAt" TIMESTAMP(3),
  PRIMARY KEY ("postId", "reporterId")
);
CREATE INDEX "ClassifiedReport_reporterId_hiddenAt_idx" ON "ClassifiedReport"("reporterId", "hiddenAt");
CREATE INDEX "ClassifiedReport_createdAt_idx" ON "ClassifiedReport"("createdAt");
COMMIT;
