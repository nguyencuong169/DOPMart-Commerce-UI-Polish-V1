CREATE TABLE "GroupOrder" (
  "id" TEXT NOT NULL,
  "inviteCode" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "orderId" TEXT,
  CONSTRAINT "GroupOrder_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GroupOrderMember" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroupOrderMember_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GroupOrderItem" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  CONSTRAINT "GroupOrderItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GroupOrder_inviteCode_key" ON "GroupOrder"("inviteCode");
CREATE UNIQUE INDEX "GroupOrder_orderId_key" ON "GroupOrder"("orderId");
CREATE INDEX "GroupOrder_ownerId_createdAt_idx" ON "GroupOrder"("ownerId","createdAt");
CREATE INDEX "GroupOrder_status_expiresAt_idx" ON "GroupOrder"("status","expiresAt");
CREATE UNIQUE INDEX "GroupOrderMember_groupId_customerId_key" ON "GroupOrderMember"("groupId","customerId");
CREATE INDEX "GroupOrderMember_customerId_joinedAt_idx" ON "GroupOrderMember"("customerId","joinedAt");
CREATE UNIQUE INDEX "GroupOrderItem_memberId_productId_key" ON "GroupOrderItem"("memberId","productId");
CREATE INDEX "GroupOrderItem_groupId_productId_idx" ON "GroupOrderItem"("groupId","productId");
ALTER TABLE "GroupOrder" ADD CONSTRAINT "GroupOrder_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupOrder" ADD CONSTRAINT "GroupOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GroupOrderMember" ADD CONSTRAINT "GroupOrderMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "GroupOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupOrderMember" ADD CONSTRAINT "GroupOrderMember_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupOrderItem" ADD CONSTRAINT "GroupOrderItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "GroupOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupOrderItem" ADD CONSTRAINT "GroupOrderItem_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "GroupOrderMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupOrderItem" ADD CONSTRAINT "GroupOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
