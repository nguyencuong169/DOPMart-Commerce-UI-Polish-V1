-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart PostgreSQL schema baseline
-- Source of truth for a fresh database. PostgreSQL 16+.
-- This file is intentionally a single complete DDL; no timestamp migrations are used.

CREATE TABLE "Category" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE "Product" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "brand" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "shelfLife" TEXT NOT NULL,
  "calories" TEXT NOT NULL,
  "sugar" TEXT NOT NULL,
  "sodium" TEXT NOT NULL,
  "protein" TEXT NOT NULL,
  "category" TEXT NOT NULL REFERENCES "Category"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "badge" TEXT NOT NULL,
  "desc" TEXT NOT NULL,
  "price" INTEGER NOT NULL CHECK ("price" >= 0),
  "costPrice" INTEGER NOT NULL DEFAULT 0 CHECK ("costPrice" >= 0),
  "costKnown" BOOLEAN NOT NULL DEFAULT false,
  "target" INTEGER NOT NULL DEFAULT 10 CHECK ("target" > 0),
  "imagePath" TEXT,
  "oldPrice" INTEGER CHECK ("oldPrice" IS NULL OR "oldPrice" >= 0),
  "isNew" BOOLEAN NOT NULL DEFAULT false,
  "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "Inventory" (
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL DEFAULT 0 CHECK ("quantity" >= 0),
  "reservedQuantity" INTEGER NOT NULL DEFAULT 0 CHECK ("reservedQuantity" >= 0 AND "reservedQuantity" <= "quantity"),
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "Customer" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "phone" TEXT,
  "passwordHash" TEXT
);

CREATE TABLE "Staff" (
  "id" TEXT PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "passwordHash" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE "Order" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "checkoutKey" TEXT,
  "address" TEXT NOT NULL DEFAULT '',
  "phone" TEXT NOT NULL DEFAULT '',
  "recipient" TEXT NOT NULL DEFAULT '',
  "payment" TEXT NOT NULL DEFAULT 'cod',
  "subtotal" INTEGER NOT NULL DEFAULT 0 CHECK ("subtotal" >= 0),
  "shippingFee" INTEGER NOT NULL DEFAULT 0 CHECK ("shippingFee" >= 0),
  "discount" INTEGER NOT NULL DEFAULT 0 CHECK ("discount" >= 0),
  "promotionCode" TEXT,
  "promotionKind" TEXT,
  "promotionValue" INTEGER CHECK ("promotionValue" IS NULL OR "promotionValue" >= 0),
  "merchandiseDiscount" INTEGER NOT NULL DEFAULT 0 CHECK ("merchandiseDiscount" >= 0),
  "shippingDiscount" INTEGER NOT NULL DEFAULT 0 CHECK ("shippingDiscount" >= 0),
  "total" INTEGER NOT NULL CHECK ("total" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Order_customerId_checkoutKey_key" UNIQUE ("customerId", "checkoutKey")
);

CREATE TABLE "OrderItem" (
  "id" TEXT PRIMARY KEY,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "productNameAtSale" TEXT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitPrice" INTEGER NOT NULL CHECK ("unitPrice" >= 0),
  "unitCostAtSale" INTEGER CHECK ("unitCostAtSale" IS NULL OR "unitCostAtSale" >= 0),
  "sourceComboId" TEXT
);

CREATE TABLE "Promotion" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "kind" TEXT NOT NULL,
  "value" INTEGER NOT NULL CHECK ("value" >= 0),
  "minimum" INTEGER NOT NULL DEFAULT 0 CHECK ("minimum" >= 0),
  "quantityLimit" INTEGER NOT NULL DEFAULT 0 CHECK ("quantityLimit" >= 0),
  "active" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3)
);

CREATE TABLE "Combo" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "desc" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "quantityLimit" INTEGER NOT NULL DEFAULT 0 CHECK ("quantityLimit" >= 0),
  "quantitySold" INTEGER NOT NULL DEFAULT 0 CHECK ("quantitySold" >= 0),
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "dailyHours" TEXT,
  "comboPrice" INTEGER NOT NULL CHECK ("comboPrice" > 0),
  "discountPct" INTEGER NOT NULL DEFAULT 0 CHECK ("discountPct" BETWEEN 0 AND 100),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Combo_date_range_check" CHECK ("startDate" IS NULL OR "endDate" IS NULL OR "startDate" <= "endDate")
);

CREATE TABLE "ComboItem" (
  "id" TEXT PRIMARY KEY,
  "comboId" TEXT NOT NULL REFERENCES "Combo"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "qty" INTEGER NOT NULL DEFAULT 1 CHECK ("qty" > 0),
  "discountPct" INTEGER CHECK ("discountPct" IS NULL OR "discountPct" BETWEEN 0 AND 100),
  CONSTRAINT "ComboItem_comboId_productId_key" UNIQUE ("comboId", "productId")
);

CREATE TABLE "StaffSession" (
  "id" TEXT PRIMARY KEY,
  "staffId" TEXT NOT NULL REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "refreshHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3)
);

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "staffId" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "action" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "StockReceipt" (
  "id" TEXT PRIMARY KEY,
  "reference" TEXT NOT NULL UNIQUE,
  "supplierName" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdBy" TEXT NOT NULL REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmedAt" TIMESTAMP(3)
);

CREATE TABLE "StockReceiptItem" (
  "id" TEXT PRIMARY KEY,
  "receiptId" TEXT NOT NULL REFERENCES "StockReceipt"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitCost" INTEGER NOT NULL CHECK ("unitCost" >= 0),
  CONSTRAINT "StockReceiptItem_receiptId_productId_key" UNIQUE ("receiptId", "productId")
);

CREATE TABLE "StockMovement" (
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "delta" INTEGER NOT NULL CHECK ("delta" <> 0),
  "reason" TEXT NOT NULL,
  "staffId" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "receiptId" TEXT REFERENCES "StockReceipt"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "CustomerSession" (
  "hash" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "CartItem" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  PRIMARY KEY ("customerId", "productId")
);

CREATE TABLE "CustomerAddress" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "recipient" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "address" TEXT NOT NULL
);

CREATE TABLE "WishlistItem" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  PRIMARY KEY ("customerId", "productId")
);


CREATE TABLE "OrderCombo" (
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "comboId" TEXT NOT NULL REFERENCES "Combo"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitPrice" INTEGER NOT NULL CHECK ("unitPrice" >= 0),
  PRIMARY KEY ("orderId", "comboId")
);

CREATE TABLE "GroupOrder" (
  "id" TEXT PRIMARY KEY,
  "inviteCode" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "ownerCartSnapshot" JSONB,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "orderId" TEXT UNIQUE REFERENCES "Order"("id") ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE "GroupOrderMember" (
  "id" TEXT PRIMARY KEY,
  "groupId" TEXT NOT NULL REFERENCES "GroupOrder"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readyAt" TIMESTAMP(3),
  CONSTRAINT "GroupOrderMember_groupId_customerId_key" UNIQUE ("groupId", "customerId"),
  CONSTRAINT "GroupOrderMember_groupId_id_key" UNIQUE ("groupId", "id")
);

CREATE TABLE "GroupOrderItem" (
  "id" TEXT PRIMARY KEY,
  "groupId" TEXT NOT NULL REFERENCES "GroupOrder"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "memberId" TEXT NOT NULL,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  CONSTRAINT "GroupOrderItem_groupId_memberId_fkey" FOREIGN KEY ("groupId", "memberId")
    REFERENCES "GroupOrderMember"("groupId", "id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "GroupOrderItem_memberId_productId_key" UNIQUE ("memberId", "productId")
);

CREATE INDEX "Product_category_active_idx" ON "Product"("category", "active");
CREATE INDEX "Product_imagePath_idx" ON "Product"("imagePath");
CREATE INDEX "Order_customerId_createdAt_idx" ON "Order"("customerId", "createdAt");
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");
CREATE INDEX "Order_promotionCode_status_idx" ON "Order"("promotionCode", "status");
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");
CREATE INDEX "Combo_isActive_status_idx" ON "Combo"("isActive", "status");
CREATE INDEX "StaffSession_staffId_idx" ON "StaffSession"("staffId");
CREATE INDEX "AuditLog_staffId_createdAt_idx" ON "AuditLog"("staffId", "createdAt");
CREATE INDEX "StockReceipt_status_createdAt_idx" ON "StockReceipt"("status", "createdAt");
CREATE INDEX "StockReceipt_createdBy_idx" ON "StockReceipt"("createdBy");
CREATE INDEX "StockReceiptItem_productId_idx" ON "StockReceiptItem"("productId");
CREATE INDEX "StockMovement_productId_createdAt_idx" ON "StockMovement"("productId", "createdAt");
CREATE INDEX "StockMovement_receiptId_idx" ON "StockMovement"("receiptId");
CREATE INDEX "StockMovement_staffId_createdAt_idx" ON "StockMovement"("staffId", "createdAt");
CREATE INDEX "CustomerSession_expiresAt_idx" ON "CustomerSession"("expiresAt");
CREATE INDEX "CustomerSession_customerId_idx" ON "CustomerSession"("customerId");
CREATE INDEX "CustomerAddress_customerId_idx" ON "CustomerAddress"("customerId");
CREATE INDEX "OrderCombo_comboId_idx" ON "OrderCombo"("comboId");
CREATE INDEX "GroupOrder_ownerId_createdAt_idx" ON "GroupOrder"("ownerId", "createdAt");
CREATE INDEX "GroupOrder_status_expiresAt_idx" ON "GroupOrder"("status", "expiresAt");
CREATE INDEX "GroupOrderMember_customerId_joinedAt_idx" ON "GroupOrderMember"("customerId", "joinedAt");
CREATE INDEX "GroupOrderItem_groupId_productId_idx" ON "GroupOrderItem"("groupId", "productId");


-- DOP Community Board MVP
CREATE TABLE "CommunityPost" ("id" TEXT PRIMARY KEY,"authorId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE RESTRICT,"category" TEXT NOT NULL,"title" TEXT NOT NULL,"body" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'ACTIVE',"expiresAt" TIMESTAMP(3) NOT NULL,"closedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "CommunityComment" ("id" TEXT PRIMARY KEY,"postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON UPDATE CASCADE ON DELETE CASCADE,"authorId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE RESTRICT,"body" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "CommunityReaction" ("id" TEXT PRIMARY KEY,"postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON UPDATE CASCADE ON DELETE CASCADE,"customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,"type" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "CommunityReaction_postId_customerId_key" UNIQUE ("postId","customerId"));
CREATE TABLE "CommunitySavedPost" ("postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON UPDATE CASCADE ON DELETE CASCADE,"customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY ("postId","customerId"));
CREATE INDEX "CommunityPost_status_expiresAt_createdAt_idx" ON "CommunityPost"("status","expiresAt","createdAt");
CREATE INDEX "CommunityPost_authorId_createdAt_idx" ON "CommunityPost"("authorId","createdAt");
CREATE INDEX "CommunityPost_category_status_createdAt_idx" ON "CommunityPost"("category","status","createdAt");
CREATE INDEX "CommunityComment_postId_createdAt_idx" ON "CommunityComment"("postId","createdAt");
CREATE INDEX "CommunitySavedPost_customerId_createdAt_idx" ON "CommunitySavedPost"("customerId","createdAt");

-- DOP Community Board image attachments
CREATE TABLE "CommunityPostImage" (
  "id" TEXT PRIMARY KEY,
  "postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "imagePath" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CommunityPostImage_postId_sortOrder_idx" ON "CommunityPostImage"("postId","sortOrder");
